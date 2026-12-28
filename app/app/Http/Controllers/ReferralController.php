<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class ReferralController extends Controller
{
    private function site(): string
    {
        $grant = request()->attributes->get('grant');
        abort_unless($grant->role === 'HO', 403);

        return $grant->site;
    }

    private function sites()
    {
        return DB::table('facilities')->where('state', 'active')->where('opens', '<=', today()->toDateString());
    }

    private function check(bool $ok, string $error): void
    {
        if (! $ok) {
            throw ValidationException::withMessages(['referral' => $error]);
        }
    }

    private function record(object $ref, string $action, ?string $note = null): void
    {
        $site = $this->site();
        $actor = auth()->id();
        DB::table('referral_events')->insert(compact('action', 'note', 'site', 'actor') + ['referral_id' => $ref->id, 'created_at' => now()]);
        DB::table('chart_events')->insert(compact('site', 'actor') + ['patient_id' => $ref->patient_id, 'action' => 'ref.'.$action, 'target' => $ref->id, 'detail' => $ref->code, 'created_at' => now()]);
    }

    public function index(Request $r)
    {
        $site = $this->site();
        $today = today()->toDateString();
        $destinations = $this->sites()->where('code', '!=', $site)->orderBy('code')->get(['code', 'en', 'ar']);
        $people = DB::table('patients')->where('facility', $site)->orderBy('reference')->get(['id', 'reference', 'alias']);
        $refs = DB::table('referrals as r')->join('patients as p', 'p.id', '=', 'r.patient_id')->where(fn ($q) => $q->where('r.origin', $site)->orWhere('r.destination', $site))->orderByDesc('r.updated_at')->get(['r.id', 'r.code', 'r.kind', 'r.origin', 'r.destination', 'r.reason', 'r.revision', 'r.status', 'r.follow_date', 'r.created_at', 'r.sender', 'p.id as patient', 'p.facility', 'p.reference']);
        $events = DB::table('referral_events as e')->join('users as u', 'u.id', '=', 'e.actor')->whereIn('e.referral_id', $refs->pluck('id'))->orderBy('e.id')->get(['e.referral_id', 'e.action', 'e.site', 'e.note', 'e.created_at', 'u.handle'])->groupBy('referral_id');
        foreach ($refs as $ref) {
            $ref->history = $events->get($ref->id, []);
            $ref->independent = $ref->sender !== auth()->id();
            $ref->owned = $ref->facility === $site;
            $ref->appointments = [];
            if ($ref->kind === 'transfer' && $ref->status === 'accepted') {
                $ref->appointments = DB::table('visits')->where('patient_id', $ref->patient)->where('status', 'scheduled')->orderBy('visit_date')->pluck('visit_date');
            }
            if (! $ref->owned) {
                unset($ref->patient,$ref->reference);
            }
            unset($ref->sender,$ref->facility);
        }

        return Inertia::render('Referrals', compact('today', 'destinations', 'people', 'refs'));
    }

    public function store(Request $r)
    {
        $site = $this->site();
        $data = $r->validate(['patient_id' => 'required|uuid', 'kind' => 'required|in:transfer,consult', 'destination' => 'required|string|max:40', 'reason' => 'required|string|min:3|max:600', 'confirmed' => 'accepted']);
        unset($data['confirmed']);
        $patient = DB::table('patients')->where('id', $data['patient_id'])->where('facility', $site)->lockForUpdate()->firstOrFail();
        $this->check($data['destination'] !== $site && $this->sites()->where('code', $data['destination'])->exists(), 'site');
        $this->check(! DB::table('referrals')->where('active_patient', $patient->id)->exists(), 'active');
        $ref = $data + ['id' => (string) Str::uuid(), 'code' => 'REF-'.strtoupper(Str::random(9)), 'origin' => $site, 'sender' => auth()->id(), 'active_patient' => $patient->id, 'created_at' => now(), 'updated_at' => now()];
        DB::table('referrals')->insert($ref);
        $this->record((object) $ref, 'requested');

        return redirect('/referrals?focus='.$ref['id']);
    }

    public function change(Request $r, string $id, string $action)
    {
        $site = $this->site();
        $ref = DB::table('referrals')->where('id', $id)->where(fn ($q) => $q->where('origin', $site)->orWhere('destination', $site))->lockForUpdate()->firstOrFail();
        $cancel = $action === 'cancelled';
        abort_unless($cancel ? $site === $ref->origin : ($site === $ref->destination && $ref->sender !== auth()->id()), 403);
        $r->validate(['revision' => 'required|integer']);
        $allowed = match ($action) {
            'accepted','rejected' => $ref->status === 'requested',
            'cancelled' => in_array($ref->status, ['requested', 'accepted']),
            'transferred' => $ref->status === 'accepted' && $ref->kind === 'transfer',
            'answered' => $ref->status === 'accepted' && $ref->kind === 'consult',
            default => false
        };
        $this->check($allowed && $ref->revision === $r->integer('revision'), 'stale');
        $p = DB::table('patients')->where('id', $ref->patient_id)->where('facility', $ref->origin)->lockForUpdate()->firstOrFail();
        if (! $cancel) {
            $this->check($this->sites()->where('code', $ref->origin)->exists(), 'site');
        }
        $note = null;
        if (in_array($action, ['cancelled', 'rejected', 'answered'])) {
            $note = $r->validate(['note' => 'required|string|min:3|max:1000'])['note'];
        }
        $update = ['status' => $action, 'revision' => $ref->revision + 1, 'updated_at' => now()];
        if ($action !== 'accepted') {
            $update['active_patient'] = null;
        }
        if ($action === 'transferred') {
            $r->validate(['follow_date' => 'required|date_format:Y-m-d|after_or_equal:today', 'confirmed' => 'accepted', 'appointments' => 'present|array']);
            $this->transfer($p, $ref, $r->follow_date, $r->appointments);
            $update['follow_date'] = $r->follow_date;
        }
        $this->check(DB::table('referrals')->where('id', $id)->where('revision', $ref->revision)->update($update) === 1, 'stale');
        $this->record($ref, $action, $note);

        return redirect('/referrals?focus='.$id);
    }

    private function transfer(object $p, object $ref, string $date, array $appointments): void
    {
        $to = $ref->destination;
        $this->check(! DB::table('patients')->where('facility', $to)->where('reference', $p->reference)->exists(), 'collision');
        $this->check(! DB::table('lab_orders')->where('patient_id', $p->id)->where('status', '!=', 'verified')->exists(), 'lab');
        $this->check(! DB::table('prescriptions')->where('patient_id', $p->id)->where('status', 'pending')->where('valid_until', '>=', today()->toDateString())->exists(), 'rx');
        $visits = DB::table('visits')->where('patient_id', $p->id)->orderBy('visit_date')->lockForUpdate()->get();
        $this->check($visits->where('status', 'scheduled')->pluck('visit_date')->all() === $appointments, 'visits');
        $visit = $visits->firstWhere('visit_date', $date);
        $this->check(! $visit || $visit->status === 'scheduled', 'date');
        if (! $visit) {
            DB::table('visits')->insert(['id' => (string) Str::uuid(), 'patient_id' => $p->id, 'visit_date' => $date, 'status' => 'scheduled', 'created_at' => now(), 'updated_at' => now()]);
        }
        foreach (DB::table('episodes')->where('patient_id', $p->id)->where('site', $ref->origin)->whereNull('closed_at')->lockForUpdate()->get() as $episode) {
            DB::table('episode_transfers')->insert(['episode_id' => $episode->id, 'referral_id' => $ref->id, 'origin' => $episode->site, 'officer' => $episode->officer, 'created_at' => now()]);
            DB::table('episodes')->where('id', $episode->id)->update(['site' => $to, 'officer' => auth()->id(), 'version' => $episode->version + 1]);
        }
        DB::table('assignments')->where('role', 'PT')->where('patient_id', $p->id)->where('site',$ref->origin)->where('state','active')->update(['site' => $to, 'updated_at' => now()]);
        DB::table('patients')->where('id',$p->id)->update(['facility' => $to, 'version' => $p->version + 1, 'updated_at' => now()]);
    }
}

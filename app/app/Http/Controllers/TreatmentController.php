<?php

namespace App\Http\Controllers;

use App\Support\Treatment;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;

class TreatmentController extends Controller
{
    private function officer()
    {
        $grant = request()->attributes->get('grant');
        abort_unless($grant?->role === 'HO', 403);

        return $grant;
    }

    private function cases(string $site)
    {
        return DB::table('episodes as e')->join('patients as p', 'e.patient_id', '=', 'p.id')
            ->join('users as u', 'u.id', '=', 'e.officer')->where('e.site', $site)->where('p.facility', $site)
            ->select('e.*', 'p.alias', 'p.reference as patient_ref', 'u.handle as owner');
    }

    private function audit(string $id, string $action): void
    {
        DB::table('workspace_events')->insert(['user_id' => auth()->id(), 'record_id' => $id, 'action' => 'care.'.$action, 'created_at' => now()]);
    }

    public function index()
    {
        $site = $this->officer()->site;
        Treatment::sync($site);
        $cases = $this->cases($site)->orderByDesc('e.opened_at')->get();
        $pending = DB::table('follow_ups as f')->join('report_windows as w', 'w.id', '=', 'f.window_id')
            ->leftJoin('check_ins as c', 'c.window_id', '=', 'w.id')->whereIn('w.episode_id', $cases->pluck('id'))
            ->whereNull('f.resolved_at')->orderBy('w.day')->get(['w.episode_id', 'w.day', 'f.trigger_code', 'c.response']);

        return Inertia::render('Care', ['today' => today()->toDateString(), 'cases' => $cases, 'pending' => $pending]);
    }

    public function show(string $id)
    {
        $g = $this->officer();
        $case = $this->cases($g->site)->where('e.id', $id)->firstOrFail();
        Treatment::sync($g->site);
        $plans = DB::table('care_plans as p')->join('users as u', 'u.id', '=', 'p.author')
            ->where('episode_id', $id)->orderByDesc('revision')->get(['p.*', 'u.handle as signer']);
        $reviews = DB::table('care_reviews as r')->join('users as u', 'u.id', '=', 'r.author')
            ->where('episode_id', $id)->orderByDesc('case_version')->get(['r.*', 'u.handle as signer']);

        return Inertia::render('Episode', ['today' => today()->toDateString(), 'episode' => $case, 'plans' => $plans,
            'windows' => Treatment::windows($id), 'reviews' => $reviews]);
    }

    public function open(string $id)
    {
        $site = $this->officer()->site;
        $patient = DB::table('patients')->where('facility', $site)->where('id', $id)->lockForUpdate()->firstOrFail();
        $episode = Treatment::open($patient, auth()->id());
        $this->audit($episode, 'opened');

        return redirect('/care/'.$episode);
    }

    public function change(Request $r, string $id, string $action)
    {
        $grant = $this->officer();
        abort_unless($grant->clinical_sign, 403);
        abort_unless(in_array($action, ['plan', 'review', 'outcome', 'close'], true), 404);
        $case = $this->cases($grant->site)->where('e.id', $id)->lockForUpdate()->firstOrFail();
        Treatment::ensure(! $case->closed_at && $r->integer('version') === $case->version, 'stale');
        $version = $case->version + 1;
        $update = ['version' => $version];
        if ($action === 'plan') {
            $data = $r->validate(['source' => 'required|string|max:120', 'source_date' => 'required|date_format:Y-m-d|before_or_equal:today',
                'instructions' => 'required|string|min:3|max:1200', 'starts' => 'required|date_format:Y-m-d|after_or_equal:today',
                'until' => 'required|date_format:Y-m-d|after:starts', 'pause' => 'nullable|date_format:Y-m-d', 'pause_reason' => 'nullable|string|max:120']);
            Treatment::sign($case, $data, auth()->id());
        } else {
            Treatment::sync($grant->site);
            $windows = Treatment::windows($id);
            if ($action === 'close') {
                $data = $r->validate(['review' => 'required|uuid', 'reason' => 'required|string|min:3|max:300']);
                $review = DB::table('care_reviews')->where('id', $data['review'])->where('episode_id', $id)
                    ->where('kind', 'outcome')->where('case_version', $case->version)->first();
                Treatment::ensure((bool) $review, 'outcome');
                Treatment::ensure(! $windows->contains(fn ($w) => ($w->trigger_code && ! $w->resolved_at) || in_array($w->status, ['awaiting', 'upcoming'], true)), 'pending');
                $update += ['closed_at' => now(), 'closure_reason' => $data['reason'], 'active_programme' => null];
            } else {
                $data = $r->validate(['basis' => 'required|string|min:3|max:500', 'decision' => 'required|string|min:3|max:500']);
                $w = null;
                if ($action === 'review') {
                    $r->validate(['window' => 'required|uuid']);
                    $w = $windows->firstWhere('id', $r->window);
                    Treatment::ensure($w && $w->trigger_code && ! $w->resolved_at, 'stale');
                    DB::table('follow_ups')->where('window_id', $w->id)->update(['resolved_at' => now()]);
                }
                DB::table('care_reviews')->insert($data + ['id' => (string) Str::uuid(), 'episode_id' => $id,
                    'kind' => $action, 'window_id' => $w?->id, 'receipt_id' => $w?->receipt, 'case_version' => $version, 'author' => auth()->id(), 'signed_at' => now()]);
            }
        }
        DB::table('episodes')->where('id', $id)->update($update);
        $this->audit($id, $action);

        return redirect('/care/'.$id);
    }

    private function linkedPatient(Request $r)
    {
        $grant = $r->attributes->get('grant');
        abort_unless($grant?->role === 'PT', 403);

        return DB::table('assignments as a')->join('patients as p', 'p.id', '=', 'a.patient_id')
            ->where('a.id', $grant->id)->where('a.user_id', auth()->id())->where('p.facility', $grant->site)
            ->select('p.id', 'p.reference', 'p.facility')->firstOrFail();
    }

    public function portal(Request $r)
    {
        $patient = $this->linkedPatient($r);
        $id = DB::table('episodes')->where('patient_id', $patient->id)->where('site', $patient->facility)->whereNull('closed_at')->value('id');
        $days = $id ? Treatment::windows($id)->map(fn ($w) => collect($w)->only(['day', 'id', 'status', 'response', 'received_at', 'receipt'])) : [];

        $today = today()->toDateString();
        $appointments = DB::table('visits')->where('patient_id', $patient->id)->where('status', 'scheduled')->where('visit_date', '>=', $today)->orderBy('visit_date')->pluck('visit_date');
        $plan = $id ? DB::table('care_plans as p')->join('report_windows as w', 'p.id', '=', 'w.plan_id')
            ->where('p.episode_id', $id)->where('w.day', $today)->whereNull('w.pause_reason')->first(['p.instructions', 'p.signed_at']) : null;

        return Inertia::render('CheckIn', compact('today', 'appointments', 'plan', 'days') + ['reference' => $patient->reference]);
    }

    public function report(Request $r)
    {
        $patient = $this->linkedPatient($r);
        $data = $r->validate(['event' => 'required|uuid', 'window' => 'required|uuid', 'response' => 'required|in:reported,needs_help']);
        $w = DB::table('report_windows as w')->join('episodes as e', 'e.id', '=', 'w.episode_id')
            ->where('e.patient_id', $patient->id)->where('e.site', $patient->facility)->where('w.id', $data['window'])
            ->select('w.*', 'e.closed_at')->lockForUpdate()->firstOrFail();
        $old = DB::table('check_ins')->where('id', $data['event'])->orWhere('window_id', $w->id)->first();
        if ($old) {
            Treatment::ensure($old->id === $data['event'] && $old->window_id === $w->id && $old->response === $data['response'] && $old->reporter === auth()->id(), 'duplicate');

            return redirect('/');
        }
        Treatment::ensure(! $w->closed_at && $w->pause_reason === null && $w->day <= today()->toDateString(), 'ineligible');
        $received = now();
        DB::table('check_ins')->insert(['id' => $data['event'], 'window_id' => $w->id, 'reporter' => auth()->id(), 'response' => $data['response'], 'received_at' => $received]);
        if ($data['response'] === 'needs_help' || $received->toDateTimeString() >= $w->due_at) {
            DB::table('follow_ups')->insertOrIgnore(['window_id' => $w->id, 'trigger_code' => $data['response'] === 'needs_help' ? 'help' : 'gap', 'opened_at' => $received]);
            DB::table('follow_ups')->where('window_id', $w->id)->update(['resolved_at' => null]);
        }
        DB::table('episodes')->where('id', $w->episode_id)->increment('version');
        $this->audit($data['event'], 'receipt');

        return redirect('/');
    }
}

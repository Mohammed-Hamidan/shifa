<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class ContactController extends Controller
{
    private function grant()
    {
        $g = request()->attributes->get('grant');
        abort_unless($g->role === 'HO', 403);

        return $g;
    }

    private function check(bool $ok, string $code = 'stale'): void
    {
        if (! $ok) {
            throw ValidationException::withMessages(['contact' => $code]);
        }
    }

    private function scope()
    {
        return DB::table('episodes as e')->join('patients as p', 'p.id', '=', 'e.patient_id')->where('p.facility', $this->grant()->site);
    }

    public function index()
    {
        $g = $this->grant();
        $cases = $this->scope()->where('e.site', $g->site)->whereNull('e.closed_at')->orderBy('p.reference')->get(['e.id', 'e.reference', 'p.reference as patient']);
        $contacts = $this->scope()->join('case_contacts as c', 'c.episode_id', '=', 'e.id')->orderByRaw('CASE WHEN c.due IS NULL THEN 1 ELSE 0 END')->orderBy('c.due')->latest('c.created_at')->get(['c.*', 'e.reference as episode', 'p.reference as patient', 'e.site as case_site']);
        $events = DB::table('contact_events as v')->join('users as u', 'u.id', '=', 'v.actor')->whereIn('v.contact_id', $contacts->pluck('id'))->orderByDesc('v.revision')->get(['v.contact_id', 'v.action', 'v.due', 'v.note', 'v.site', 'v.created_at', 'u.handle'])->groupBy('contact_id');
        foreach ($contacts as $c) {
            $c->history = $events->get($c->id, []);
        }

        return Inertia::render('Contacts', compact('cases', 'contacts') + ['today' => today()->toDateString()]);
    }

    private function log(string $id, string $action, array $state, ?string $note = null): void
    {
        DB::table('contact_events')->insert($state + compact('action', 'note') + ['contact_id' => $id, 'actor' => auth()->id(), 'site' => $this->grant()->site, 'created_at' => now()]);
    }

    public function store(Request $r)
    {
        $g = $this->grant();
        $d = $r->validate(['episode_id' => 'required|uuid', 'token' => ['required', 'string', 'regex:/^[a-zA-Z][a-zA-Z0-9_-]{1,15}$/'], 'setting' => 'required|in:household,work,other', 'due' => 'required|date_format:Y-m-d|after_or_equal:today', 'confirmed' => 'accepted']);
        $this->scope()->where('e.site', $g->site)->where('e.id', $d['episode_id'])->whereNull('e.closed_at')->lockForUpdate()->firstOrFail();
        $token = strtoupper($d['token']);
        $this->check(! DB::table('case_contacts')->where('episode_id', $d['episode_id'])->where('token', $token)->exists(), 'duplicate');
        $id = (string) Str::uuid();
        $state = ['status' => 'listed', 'due' => $d['due'], 'revision' => 1];
        DB::table('case_contacts')->insert($state + compact('id', 'token') + ['code' => 'CT-'.strtoupper(Str::random(9)), 'episode_id' => $d['episode_id'], 'setting' => $d['setting'], 'site' => $g->site, 'created_at' => now()]);
        $this->log($id, 'listed', $state);

        return redirect('/contacts?focus='.$id);
    }

    public function change(Request $r, string $id, string $action)
    {
        $g = $this->grant();
        $c = $this->scope()->join('case_contacts as c', 'c.episode_id', '=', 'e.id')->where('c.id', $id)->lockForUpdate()->firstOrFail(['c.*']);
        $allowed = match ($c->status) {
            'listed' => ['attempt', 'scheduled', 'declined'],
            'scheduled' => ['attempt', 'scheduled', 'declined', 'screened', 'review'],
            'review' => ['reschedule', 'completed'],
            default => []
        };
        $this->check(in_array($action, $allowed, true) && $r->integer('revision') === $c->revision);
        $clinical = in_array($action, ['screened', 'review', 'completed']);
        abort_if($clinical && ! $g->clinical_sign, 403);
        $closed = in_array($action, ['screened', 'declined', 'completed']);
        $data = $r->validate(['revision' => 'required|integer', 'note' => ($clinical || $action === 'declined' ? 'required' : 'nullable').'|string|max:500', 'due' => $closed ? 'prohibited' : 'required|date_format:Y-m-d|after_or_equal:today', 'confirmed' => in_array($action, ['scheduled', 'screened', 'review']) ? 'accepted' : 'sometimes|boolean']);
        $status = match ($action) {
            'attempt' => 'listed','screened' => 'completed','reschedule' => 'review',default => $action
        };
        $state = ['revision' => $c->revision + 1, 'due' => $closed ? null : $data['due'], 'status' => $status];
        $this->check(DB::table('case_contacts')->where('id', $id)->where('revision', $c->revision)->update($state) === 1);
        $this->log($id,$action,$state,$data['note'] ?? null);

        return redirect('/contacts?focus='.$id);
    }
}

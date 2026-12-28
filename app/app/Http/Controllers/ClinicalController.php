<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class ClinicalController extends Controller
{
    private function grant(bool $lab = false, bool $sign = false)
    {
        $g = request()->attributes->get('grant');
        abort_unless($g->role === 'HO' || ($lab && $g->role === 'LT'), 403);
        abort_if($sign && ! $g->clinical_sign, 403);

        return $g;
    }

    private function patient(string $id, bool $sign = false)
    {
        return DB::table('patients')->where('facility', $this->grant(false, $sign)->site)->where('id', $id)->firstOrFail();
    }

    private function base(string $patient): array
    {
        return ['id' => (string) Str::uuid(), 'patient_id' => $patient, 'site' => $this->grant(true)->site, 'actor' => auth()->id(), 'created_at' => now()];
    }

    private function log(string $patient, string $action, string $target, ?string $detail = null): void
    {
        $base = $this->base($patient);
        unset($base['id']);
        DB::table('chart_events')->insert($base + compact('action', 'target', 'detail'));
    }

    private function events(string $patient, ?string $target = null)
    {
        $rows = DB::table('chart_events as e')->join('users as u', 'e.actor', '=', 'u.id')->where('e.patient_id', $patient)->where('e.site', $this->grant(true)->site)->when($target, fn ($q) => $q->where('target', $target))->orderByDesc('e.id')->get(['e.action', 'e.target', 'e.created_at', 'e.detail', 'u.handle']);
        $g = $this->grant(true);
        if (! $target || ($g->role === 'HO' && ! $g->clinical_sign)) {
            foreach ($rows as $event) {
                if (in_array($event->action, ['submitted', 'returned'])) {
                    $event->detail = null;
                }
            }
        }

        return $rows;
    }

    private function orders()
    {
        return DB::table('lab_orders as l')->join('patients as p', 'l.patient_id', '=', 'p.id')->where('l.site', $this->grant(true)->site)->whereColumn('p.facility', 'l.site')->latest('l.created_at')->select('l.id', 'l.code', 'l.specimen', 'l.test', 'l.sample', 'l.status', 'l.created_at', 'p.reference', 'l.revision');
    }

    public function index(?string $order = null)
    {
        $g = $this->grant(true);
        $queue = $this->orders()->get();
        $selected = null;
        $events = [];
        if ($order) {
            $selected = $this->orders()->where('l.id', $order)->addSelect('l.patient_id', 'l.result', 'l.technician')->firstOrFail();
            if ($g->role === 'HO' && ! $g->clinical_sign && $selected->status !== 'verified') {
                $selected->result = null;
            }
            $selected->independent = $selected->technician !== auth()->id();
            unset($selected->technician);
            $this->log($selected->patient_id, 'lab.view', $order);
            $events = $this->events($selected->patient_id, $order);
            if ($g->role === 'LT') {
                unset($selected->patient_id);
            }
        }
        $directory = $g->clinical_sign && $g->role === 'HO' ? DB::table('patients')->where('facility', $g->site)->orderBy('reference')->get(['id', 'reference', 'alias']) : [];

        return Inertia::render('Laboratory', compact('queue', 'selected', 'events', 'directory') + ['today' => today()->toDateString()]);
    }

    public function chart(string $patient)
    {
        $person = $this->patient($patient);
        $this->log($patient, 'chart.view', $patient);
        $scope = ['patient_id' => $patient, 'site' => $person->facility];
        $prior = DB::table('referrals')->where('patient_id', $patient)->where('status', 'transferred')->where('origin', '!=', $person->facility)->pluck('origin')->unique();
        $sites = $prior->concat([$person->facility]);
        $notes = DB::table('consultations')->join('users', 'users.id', '=', 'consultations.actor')->where('patient_id', $patient)->whereIn('site', $sites)->latest('consultations.created_at')->get(['consultations.*', 'users.handle']);
        $files = DB::table('chart_files')->where('patient_id', $patient)->whereIn('site', $sites)->latest()->get(['id', 'title', 'mime', 'bytes', 'created_at', 'archived_at', 'site']);
        $previous = [
            'results' => DB::table('lab_orders')->where('patient_id', $patient)->whereIn('site', $prior)->where('status', 'verified')->latest('verified_at')->get(['site', 'test', 'result', 'verified_at']),
            'medication' => DB::table('prescriptions as r')->join('medicines as m', 'm.id', '=', 'r.medicine_id')->where('patient_id', $patient)->whereIn('m.site', $prior)->where('r.status', 'dispensed')->latest('r.closed_at')->get(['m.site', 'm.name', 'r.quantity', 'm.unit', 'r.closed_at']),
            'closed' => DB::table('episodes')->where('patient_id', $patient)->whereIn('site', $prior)->whereNotNull('closed_at')->get(['site', 'reference', 'closed_at', 'closure_reason']),
        ];
        $queue = $this->orders()->where('l.patient_id', $patient)->selectRaw("CASE WHEN l.status='verified' THEN l.result END as result")->get();
        $visits = DB::table('visits')->where('patient_id', $patient)->latest('visit_date')->get(['visit_date', 'status']);
        $episodes = DB::table('episodes')->where($scope)->latest('opened_at')->get(['id', 'reference', 'opened_at', 'closed_at']);

        return Inertia::render('Clinical', compact('person', 'notes', 'files', 'queue', 'visits', 'episodes', 'previous') + ['events' => $this->events($patient), 'today' => today()->toDateString()]);
    }

    public function consult(Request $r, string $patient)
    {
        $this->patient($patient, true);
        $entry = $this->base($patient) + $r->validate(array_fill_keys(['history', 'findings', 'assessment', 'plan'], 'required|string|max:3000'));
        DB::table('consultations')->insert($entry);
        $this->log($patient, 'consult', $entry['id']);

        return redirect('/clinical/'.$patient);
    }

    public function order(Request $r, string $patient)
    {
        $this->patient($patient, true);
        $entry = $this->base($patient) + $r->validate(['test' => 'required|string|max:90', 'sample' => 'required|string|max:60']) + ['code' => 'LAB-'.strtoupper(Str::random(10))];
        DB::table('lab_orders')->insert($entry);
        $this->log($patient, 'ordered', $entry['id'], $entry['code']);

        return redirect('/lab/'.$entry['id']);
    }

    public function advance(Request $r, string $order, string $step)
    {
        $g = $this->grant(true);
        $review = in_array($step, ['verified', 'returned'], true);
        abort_unless($review ? ($g->role === 'HO' && $g->clinical_sign) : $g->role === 'LT', 403);
        $row = DB::table('lab_orders')->where('site', $g->site)->where('id', $order)->lockForUpdate()->firstOrFail();
        abort_unless(DB::table('patients')->where('facility', $g->site)->where('id', $row->patient_id)->exists(), 404);
        $r->validate(['revision' => 'required|integer']);
        $allowed = match ($step) {
            'collected' => ['ordered'],'received' => ['collected'],'submitted' => ['received', 'returned'],'returned','verified' => ['submitted'],default => []
        };
        if (! in_array($row->status, $allowed, true) || $row->revision !== $r->integer('revision')) {
            throw ValidationException::withMessages(['revision' => 'stale']);
        }
        abort_if($review && $row->technician === auth()->id(), 403);
        $changes = ['status' => $step, 'revision' => $row->revision + 1];
        $detail = null;
        if ($step === 'collected') {
            $detail = $changes['specimen'] = 'SP-'.strtoupper(Str::random(10));
        }
        if ($step === 'received') {
            $r->validate(['specimen' => 'required|string']);
            if ($r->specimen !== $row->specimen) {
                throw ValidationException::withMessages(['specimen' => 'mismatch']);
            }
        }
        if ($step === 'submitted') {
            $changes['result'] = $r->validate(['result' => 'required|string|max:3000'])['result'];
            $detail = $changes['result'];
            $changes['technician'] = auth()->id();
        }
        if ($step === 'returned') {
            $detail = $r->validate(['reason' => 'required|string|max:300'])['reason'];
        }
        if ($step === 'verified') {
            $changes['verified_at'] = now();
        }
        if (! DB::table('lab_orders')->where('id', $order)->where('revision', $row->revision)->update($changes)) {
            throw ValidationException::withMessages(['revision' => 'stale']);
        }
        $this->log($row->patient_id, $step, $order, $detail);

        return redirect('/lab/'.$order);
    }

    public function upload(Request $r, string $patient)
    {
        $this->patient($patient);
        $r->validate(['title' => 'required|string|max:100', 'file' => 'required|file|mimetypes:application/pdf,image/jpeg,image/png|max:1900']);
        $file = $r->file('file');
        $bytes = $file->get();
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->buffer($bytes);
        $valid = match ($mime) {
            'application/pdf' => str_starts_with($bytes, '%PDF-') && str_contains(substr($bytes, -1024), '%%EOF'),
            'image/png', 'image/jpeg' => (@getimagesizefromstring($bytes)['mime'] ?? null) === $mime,
            default => false,
        };
        if (! $valid) {
            throw ValidationException::withMessages(['file' => 'invalid']);
        }
        $entry = $this->base($patient) + ['title' => $r->title, 'mime' => $mime, 'bytes' => strlen($bytes), 'payload' => base64_encode($bytes)];
        DB::table('chart_files')->insert($entry);
        $this->log($patient, 'uploaded', $entry['id']);

        return redirect('/clinical/'.$patient);
    }

    public function file(Request $r, string $patient, string $file)
    {
        $p = $this->patient($patient, $r->isMethod('post'));
        $q = DB::table('chart_files')->where('patient_id', $patient)->where('id', $file)->whereNull('archived_at')
            ->where(function ($q) use ($r, $patient, $p) {
                $q->where('site', $p->facility);
                if ($r->isMethod('get')) {
                    $q->orWhereIn('site', DB::table('referrals')->where('patient_id', $patient)->where('status', 'transferred')->select('origin'));
                }
            });
        if ($r->isMethod('post')) {
            abort_unless($q->update(['archived_at' => now()]), 404);
            $this->log($patient, 'archived', $file);

            return redirect('/clinical/'.$patient);
        }
        $row = $q->firstOrFail();
        $this->log($patient, 'downloaded', $file);
        $ext = match ($row->mime) {
            'application/pdf' => 'pdf','image/jpeg' => 'jpg','image/png' => 'png'
        };

        return response(base64_decode($row->payload), 200, ['Content-Type' => $row->mime, 'Content-Disposition' => 'attachment; filename="'.$file.'.'.$ext.'"', 'X-Content-Type-Options' => 'nosniff']);
    }
}

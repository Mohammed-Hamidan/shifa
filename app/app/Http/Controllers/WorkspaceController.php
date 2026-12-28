<?php

namespace App\Http\Controllers;

use App\Models\Patient;
use App\Models\Visit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class WorkspaceController extends Controller
{
    private function scoped()
    {
        return Patient::where('facility', request()->attributes->get('grant')->site);
    }

    private function patient(string $id, bool $write = false): Patient
    {
        $query = $this->scoped();
        if ($write) {
            $query->lockForUpdate();
        }
        $patient = $query->findOrFail($id);
        Gate::authorize($write ? 'update' : 'view', $patient);

        return $patient;
    }

    private function visits()
    {
        return Visit::join('patients', 'patients.id', '=', 'visits.patient_id')
            ->where('patients.facility', request()->attributes->get('grant')->site)
            ->select('visits.id', 'patient_id', 'alias', 'reference', 'visit_date', 'status')
            ->orderBy('visit_date')->orderBy('reference');
    }

    private function record(string $action, string $id): void
    {
        DB::table('workspace_events')->insert([
            'user_id' => auth()->id(), 'action' => $action, 'record_id' => $id, 'created_at' => now(),
        ]);
    }

    public function overview()
    {
        $day = today();
        $week = collect(range(0, 6))->map(fn ($i) => $day->copy()->addDays($i)->toDateString());
        $visits = $this->visits()->whereIn('visit_date', $week)->get();

        return Inertia::render('Dashboard', [
            'today' => $day->toDateString(),
            'total' => $this->scoped()->count(),
            'week' => $week->map(fn ($date) => ['date' => $date,
                'count' => $visits->where('visit_date', $date)->where('status', 'scheduled')->count()]),
            'visits' => $visits->where('visit_date', $day->toDateString())->values(),
            'recent' => $this->scoped()->latest('id')->limit(5)->get(['id', 'alias', 'reference']),
        ]);
    }

    public function patients()
    {
        return Inertia::render('Patients', [
            'today' => today()->toDateString(),
            'patients' => $this->scoped()->latest('id')->get(['id', 'alias', 'reference', 'birth_year', 'sex']),
        ]);
    }

    private function fields(Request $request): array
    {
        return $request->validate([
            'alias' => ['required', 'string', 'min:2', 'max:50'],
            'birth_year' => ['required', 'integer', 'between:1900,'.today()->year],
            'sex' => ['required', 'in:M,F,U'],
        ]);
    }

    public function store(Request $request)
    {
        $fields = $this->fields($request);
        $patient = DB::transaction(function () use ($fields) {
            $patient = new Patient($fields);
            $patient->facility = request()->attributes->get('grant')->site;
            $patient->reference = 'LY-'.Str::upper(Str::random(8));
            $patient->save();
            $this->record('patient.created', $patient->id);

            return $patient;
        });

        return redirect('/patients/'.$patient->id);
    }

    public function show(string $id)
    {
        $patient = $this->patient($id);

        return Inertia::render('Patient', [
            'today' => today()->toDateString(),
            'patient' => $patient,
            'episodes' => DB::table('episodes')->where('patient_id', $patient->id)->where('site', $patient->facility)->orderByDesc('opened_at')->get(['id', 'reference', 'opened_at', 'closed_at']),
            'visits' => $this->visits()->where('patient_id', $id)->get(),
        ]);
    }

    public function update(Request $request, string $id)
    {
        $fields = $this->fields($request);
        $request->validate(['version' => 'required|integer']);
        DB::transaction(function () use ($id, $request, $fields) {
            $patient = $this->patient($id, true);
            if ($patient->version !== $request->integer('version')) {
                throw ValidationException::withMessages(['version' => 'stale']);
            }
            $patient->fill($fields);
            $patient->version++;
            $patient->save();
            $this->record('patient.updated', $id);
        });

        return redirect('/patients/'.$id);
    }

    public function appointments()
    {
        return Inertia::render('Appointments', [
            'today' => today()->toDateString(),
            'visits' => $this->visits()->get(),
        ]);
    }

    public function schedule(Request $request, string $id)
    {
        $data = $request->validate(['visit_date' => 'required|date_format:Y-m-d|after_or_equal:today']);
        DB::transaction(function () use ($id, $data) {
            $patient = $this->patient($id, true);
            if ($patient->visits()->where($data)->exists()) {
                throw ValidationException::withMessages(['visit_date' => 'duplicate']);
            }
            $visit = $patient->visits()->create($data);
            $this->record('visit.scheduled', $visit->id);
        });

        return redirect('/patients/'.$id);
    }

    public function transition(Request $request, string $id)
    {
        $status = $request->validate(['status' => 'required|in:completed,cancelled'])['status'];
        DB::transaction(function () use ($id, $status) {
            $visit = Visit::whereIn('patient_id', $this->scoped()->select('id'))->lockForUpdate()->findOrFail($id);
            $this->patient($visit->patient_id, true);
            if ($visit->status !== 'scheduled' || ($status === 'completed' && $visit->visit_date > today()->toDateString())) {
                throw ValidationException::withMessages(['status' => 'invalid']);
            }
            $visit->status = $status;
            $visit->save();
            $this->record('visit.'.$status, $id);
        });

        return back();
    }
}

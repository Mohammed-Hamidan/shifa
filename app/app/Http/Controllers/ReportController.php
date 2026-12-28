<?php

namespace App\Http\Controllers;

use App\Support\Access;
use App\Support\ReportData;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Symfony\Component\Process\Process;

class ReportController extends Controller
{
    private function grant(Request $request, string ...$roles): object
    {
        $grant = $request->attributes->get('grant');
        abort_unless($grant && in_array($grant->role, $roles, true), 403);

        return $grant;
    }

    public function index(Request $request)
    {
        $grant = $this->grant($request, 'NM', 'DA');
        $analyst = $grant->role === 'DA';
        $specs = $analyst ? DB::table('report_specs')->where('owner', auth()->id())->latest()->get()->map(function ($s) {
            $s->definition = json_decode($s->definition, true);

            return $s;
        }) : [];
        $editions = DB::table('report_editions as e')->join('users as a', 'a.id', '=', 'e.author')
            ->leftJoin('users as u', 'u.id', '=', 'e.reviewer')
            ->when($analyst, fn ($q) => $q->where('e.author', auth()->id()))
            ->orderByDesc('e.created_at')->orderByDesc('e.revision')
            ->get(['e.*', 'a.handle as prepared', 'u.handle as reviewed'])->map(function ($row) {
                $row->snapshot = json_decode($row->snapshot, true);
                $row->independent = $row->author !== auth()->id();

                return $row;
            });
        $files = $grant->export_reports ? DB::table('report_files')->where('grant_id', $grant->id)
            ->where('requester', auth()->id())->where('expires_at', '>', now())->whereNotNull('payload')
            ->orderByDesc('expires_at')->get(['id', 'edition_id', 'expires_at', 'format']) : [];

        return Inertia::render('Reports', ['specs' => $specs, 'editions' => $editions, 'files' => $files,
            'options' => $analyst ? ReportData::options($grant) : [], 'focus' => session('report_focus')]);
    }

    public function save(Request $r)
    {
        $g = $this->grant($r, 'DA');
        $spec = $r->validate(['title' => ['required', 'string', 'max:68', 'regex:/^[^\p{C}]+$/u'], 'source' => 'required|in:local,example',
            'language' => 'required|in:ar,en', 'month' => 'required|date_format:Y-m', 'region' => 'nullable|string|max:30', 'site' => 'nullable|string|max:20',
            'grouping' => 'required|in:site,region', 'metrics' => 'required|array|list|min:1|max:7',
            'metrics.*' => 'required|string|distinct|in:'.implode(',', ReportData::METRICS)]);
        ReportData::build($g, $spec);
        $id = (string) Str::uuid();
        DB::table('report_specs')->insert(['id' => $id, 'owner' => auth()->id(), 'definition' => json_encode($spec, JSON_THROW_ON_ERROR), 'created_at' => now()]);
        Access::log('report.saved', $id);

        return redirect('/reports')->with('report_focus', $id);
    }

    public function prepare(Request $r, string $id)
    {
        $g = $this->grant($r, 'DA');
        $spec = DB::table('report_specs')->where('owner', auth()->id())->where('id', $id)->lockForUpdate()->firstOrFail();
        $old = DB::table('report_editions')->where('spec_id', $id)->orderByDesc('revision')->first();
        $note = $r->validate(['note' => ($old ? 'required' : 'nullable').'|string|max:180'])['note'] ?? null;
        $data = ReportData::build($g, json_decode($spec->definition, true));
        if ($old && $old->status === 'pending') {
            DB::table('report_editions')->where('id', $old->id)->update(['status' => 'superseded']);
        }
        $key = (string) Str::uuid();
        DB::table('report_editions')->insert(['id' => $key, 'spec_id' => $id, 'revision' => ($old->revision ?? 0) + 1,
            'status' => $data['issues'] ? 'blocked' : 'pending', 'author' => auth()->id(), 'created_at' => now(), 'note' => $note,
            'snapshot' => json_encode($data, JSON_THROW_ON_ERROR), 'digest' => ReportData::digest($data)]);
        Access::log('report.prepared', $key);

        return redirect('/reports')->with('report_focus', $key);
    }

    public function decide(Request $r, string $id)
    {
        $g = $this->grant($r, 'NM');
        $input = $r->validate(['decision' => 'required|in:approved,rejected', 'reason' => 'required|string|min:3|max:180', 'digest' => 'required|string|size:64']);
        $row = DB::table('report_editions')->where('id', $id)->lockForUpdate()->firstOrFail();
        abort_if($row->author === auth()->id(), 403);
        $snap = json_decode($row->snapshot, true);
        ReportData::check($row->status === 'pending' && $row->digest === $input['digest'] && ! $snap['issues'], 'state');
        $decision = $input['decision'];
        if ($decision === 'approved') {
            $fresh = ReportData::build($g, $snap['definition']);
            if (ReportData::digest($fresh) !== $row->digest || ReportData::digest($snap) !== $row->digest) {
                $decision = 'stale';
            }
        }
        DB::table('report_editions')->where('id', $id)->update(['status' => $decision, 'reviewer' => auth()->id(),
            'reviewed_at' => now(), 'decision' => $input['reason']]);
        Access::log('report.'.$decision, $id);

        return redirect('/reports')->with('report_focus', $id);
    }

    private function allowed($grant, $edition): bool
    {
        return $grant && $grant->export_reports && $edition && $edition->status === 'approved'
            && ($grant->role === 'NM' || ($grant->role === 'DA' && $edition->author === auth()->id()))
            && ReportData::digest(json_decode($edition->snapshot, true)) === $edition->digest;
    }

    public function generate(Request $r, string $id)
    {
        $g = $r->attributes->get('grant');
        $format = $r->validate(['format' => 'required|in:pdf,xlsx'])['format'];
        $edition = DB::table('report_editions')->find($id);
        if (! $this->allowed($g, $edition)) {
            Access::log('export.denied', $id);

            return response('Forbidden', 403);
        }
        $input = ['format' => $format, 'data' => json_decode($edition->snapshot, true), 'id' => $id, 'revision' => $edition->revision,
            'approved' => $edition->reviewed_at, 'digest' => $edition->digest, 'prepared' => $edition->created_at];
        $process = new Process([config('services.reports.node'), base_path('scripts/render-report.mjs')], base_path());
        $process->setInput(json_encode($input, JSON_THROW_ON_ERROR))->setTimeout(45);
        try {
            $process->mustRun();
        } catch (\Throwable $e) {
            logger()->error('Report renderer failed', ['id' => $id, 'error' => substr($process->getErrorOutput(), 0, 500)]);
            ReportData::check(false, 'renderer');
        }
        $bytes = $process->getOutput();
        ReportData::check(str_starts_with($bytes, $format === 'pdf' ? '%PDF-' : 'PK'), 'renderer');
        $key = (string) Str::uuid();
        DB::table('report_files')->where('expires_at', '<=', now())->delete();
        DB::table('report_files')->insert(['id' => $key, 'edition_id' => $id, 'grant_id' => $g->id, 'requester' => auth()->id(),
            'expires_at' => now()->addMinutes(15), 'format' => $format, 'checksum' => hash('sha256', $bytes), 'payload' => base64_encode($bytes)]);
        Access::log('export.'.$format, $key, $id);

        return redirect('/reports')->with('report_focus', $id);
    }

    public function download(Request $r, string $id)
    {
        $g = $r->attributes->get('grant');
        $file = DB::table('report_files')->find($id);
        $edition = $file ? DB::table('report_editions')->find($file->edition_id) : null;
        if (! $this->allowed($g, $edition) || $file->requester !== auth()->id() || $file->grant_id !== $g->id) {
            Access::log('download.denied', $id);
            abort(403);
        }
        $bytes = base64_decode($file->payload ?? '', true);
        if ($file->expires_at <= now()->toDateTimeString() || ! $bytes || hash('sha256', $bytes) !== $file->checksum) {
            Access::log('download.unavailable', $id);
            abort(410);
        }
        Access::log('download.'.$file->format, $id, $file->checksum);
        $mime = $file->format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

        return response($bytes,200,['Content-Type' => $mime, 'Content-Disposition' => 'attachment; filename="SHIFA-'.substr($edition->id,0,8).'-v'.$edition->revision.'.'.$file->format.'"', 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, no-store']);
    }
}

<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ReportData
{
    public const METRICS = ['active', 'new', 'closed', 'coverage', 'pending', 'due', 'received'];

    public static function options(object $grant): array
    {
        $now = CarbonImmutable::now();
        $out = [];
        foreach (['example', 'local'] as $source) {
            $example = $source === 'example';
            $last = $example ? CarbonImmutable::parse('2026-11-01') : $now->startOfMonth();
            $out[$source] = ['months' => array_map(fn ($i) => $last->subMonths($i)->format('Y-m'), range(0, 11)),
                'sites' => (new ProgrammeSnapshot)->sites($grant, $example, $now)];
        }

        return $out;
    }

    public static function check(bool $valid, string $reason): void
    {
        if (! $valid) {
            throw ValidationException::withMessages(['report' => $reason]);
        }
    }

    public static function build(object $grant, array $spec): array
    {
        $source = $spec['source'];
        $options = self::options($grant)[$source];
        self::check(in_array($spec['month'], $options['months'], true), 'period');
        $area = $spec['region'] ?? '';
        $code = $spec['site'] ?? '';
        self::check(collect($options['sites'])->contains(fn ($s) => (! $area || $s['region'] === $area) && (! $code || $s['code'] === $code)), 'scope');
        $data = (new ProgrammeSnapshot)->build($grant, $source === 'example', $spec['month'], $area, $code, CarbonImmutable::now()->startOfSecond());
        $sites = collect($data['sites'])->keyBy('code');
        $rows = [];
        $metrics = $spec['metrics'];
        $project = function ($item) use ($metrics) {
            $values = [];
            foreach ($metrics as $key) {
                $values[$key] = $item[$key] ?? ($key === 'coverage' && $item['due'] === 0 ? 'na' : 'hidden');
            }

            return $values;
        };
        $issues = [];
        if ($data['partial']) {
            $issues[] = 'partial';
        }
        if (! $data['rows']) {
            $issues[] = 'empty';
        }
        $codes = array_column($data['rows'], 'code');
        if (count($codes) !== count(array_unique($codes))) {
            $issues[] = 'duplicate';
        }
        foreach ($data['rows'] as $item) {
            if ($item['received'] !== null && $item['received'] > $item['due']) {
                $issues[] = 'counts';
            }
            $site = $sites[$item['code']];
            if (blank($site['en']) || blank($site['ar']) || blank($site['region'])) {
                $issues[] = 'missing';
            }
        }
        if ($source === 'local') {
            $from = $data['month'].'-01';
            $episodes = ProgrammeSnapshot::episodesAt(CarbonImmutable::parse($data['cutoff'])->addSecond());
            $invalid = DB::query()->fromSub($episodes,'e')->whereIn('site', $codes)->where('opened_at', '<=', $data['cutoff'])
                ->whereColumn('closed_at', '<', 'opened_at')->exists();
            if ($invalid) {
                $issues[] = 'dates';
            }
            if (DB::table('report_windows as w')->joinSub($episodes,'e', 'e.id', '=', 'w.episode_id')
                ->join('follow_ups as f', 'f.window_id', '=', 'w.id')->whereIn('e.site', $codes)->whereNotNull('w.pause_reason')
                ->whereBetween('w.due_at', [$from, $data['cutoff']])->exists()) {
                $issues[] = 'pause';
            }
        }
        foreach ($data[$spec['grouping'] === 'site' ? 'rows' : 'regions'] as $item) {
            $label = $item['region'];
            if (isset($item['code'])) {
                $site = $sites[$item['code']];
                $label = $site[$spec['language']].' · '.$item['code'];
            }
            $rows[] = ['label' => $label, 'values' => $project($item)];
        }
        $summary = $project($data['summary']);

        return ['definition' => $spec, 'cutoff' => $data['cutoff'], 'metricVersion' => $data['revision'],
            'sites' => count($codes), 'rows' => $rows, 'summary' => $summary, 'issues' => array_values(array_unique($issues)),
            'suppressed' => in_array('hidden', $summary, true)];
    }

    public static function digest(array $data): string
    {
        return hash('sha256',json_encode($data,JSON_THROW_ON_ERROR));
    }
}

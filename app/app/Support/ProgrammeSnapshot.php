<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class ProgrammeSnapshot
{
    public const REVISION = 'TB.1';

    private const FIELDS = ['new', 'active', 'closed', 'due', 'received', 'pending'];

    private const MINIMUM = 5;

    // Illustrative monthly submissions only. These never enter the care tables.
    private const EXAMPLES = [
        ['TRP-01', 'West', 'Tripoli clinic', 'عيادة طرابلس', 3000, 2670],
        ['MIS-01', 'West', 'Misrata clinic', 'عيادة مصراتة', 1700, 1445],
        ['BEN-01', 'East', 'Benghazi clinic', 'عيادة بنغازي', 2300, 2024],
        ['DER-01', 'East', 'Derna clinic', 'عيادة درنة', 1000, 820],
        ['SEB-01', 'South', 'Sabha clinic', 'عيادة سبها', 1300, 1079],
        ['KUF-01', 'South', 'Kufra clinic', 'عيادة الكفرة', 700, 562],
    ];

    public function sites(object $grant, bool $example, CarbonImmutable $asOf): array
    {
        $sites = $example ? array_map(fn ($row) => ['code' => $row[0], 'region' => $row[1], 'en' => $row[2], 'ar' => $row[3], 'opens' => '2025-01-01'], self::EXAMPLES) :
            DB::table('facilities')->whereIn('state', ['active', 'retired'])->where('opens', '<=', $asOf->toDateString())
                ->orderBy('code')->get(['code', 'region', 'en', 'ar', 'opens', 'state', 'updated_at'])->map(fn ($r) => [
                    'code' => $r->code, 'region' => $r->region, 'en' => $r->en, 'ar' => $r->ar, 'opens' => $r->opens,
                    'retired' => $r->state === 'retired' ? $r->updated_at : null,
                ])->all();

        return array_values(array_filter($sites, fn ($s) => match ($grant->role) {
            'NM', 'DA' => true,
            'RC' => $s['region'] === $grant->region,
            'FM' => $s['code'] === $grant->site,
            default => false
        }));
    }

    private function example(string $code, CarbonImmutable $start): array
    {
        $i = array_search($code, array_column(self::EXAMPLES, 0), true);
        [, , , ,$base,$count] = self::EXAMPLES[$i];
        $step = ($start->year - 2026) * 12 + $start->month - 11;
        $active = round($base / 11);
        $change = fn (int $n) => 2 + (($i - $n) % 3) + [0, -3, 2, -1, 1, -1][(-$n) % 6];
        for ($k = 0; $k > $step; $k--) {
            $active -= $change($k);
        }
        $closed = 7 + ($i * 3 - $step * 5) % 9;
        $due = (int) round($base * (1 + $step * .012 + .045 * sin($step * 1.5)));
        $received = (int) round($due * ($count / $base + .035 * sin($step * 1.3) + .002 * $step));

        return ['new' => $closed + $change($step), 'closed' => $closed, 'active' => (int) $active, 'due' => $due,
            'received' => $received, 'pending' => 5 + (($i * 3 - $step * 7) % 15)];
    }

    // Only released cells can participate in a roll-up. Null means withheld, never zero.
    public static function protect(array $row, int $people): array
    {
        $small = fn (int $n) => $n > 0 && $n < self::MINIMUM;
        if ($small($people) || $small($row['new']) || $small($row['active']) || $small($row['closed'])) {
            return array_fill_keys(self::FIELDS, null);
        }
        if ($small($row['pending'])) {
            $row['pending'] = null;
        }
        if ($small($row['due']) || $small($row['received']) || $small($row['due'] - $row['received'])) {
            $row['due'] = $row['received'] = null;
        }

        return $row;
    }

    public static function total(array $rows): array
    {
        $out = [];
        foreach (self::FIELDS as $field) {
            $values = array_column($rows, $field);
            $out[$field] = in_array(null, $values, true) ? null : array_sum($values);
        }
        $out['coverage'] = $out['due'] ? round(100 * $out['received'] / $out['due'], 1) : null;

        return $out;
    }

    public static function episodesAt(CarbonImmutable $end)
    {
        // Credit the site responsible at the period boundary, even after a later transfer.
        return DB::table('episodes as ep')->select('ep.id', 'ep.patient_id', 'ep.opened_at', 'ep.closed_at')
            ->selectRaw('COALESCE((SELECT et.origin FROM episode_transfers et WHERE et.episode_id = ep.id AND et.created_at >= ? ORDER BY et.id LIMIT 1), ep.site) AS site', [$end]);
    }

    private function local(array $sites, CarbonImmutable $start, CarbonImmutable $end, CarbonImmutable $asOf): array
    {
        $codes = array_column($sites, 'code');
        $episodes = self::episodesAt($end);
        $base = fn () => DB::query()->fromSub($episodes, 'e')->whereIn('e.site', $codes)->where('e.opened_at', '<', $end)
            ->where(fn ($q) => $q->whereNull('e.closed_at')->orWhere('e.closed_at', '>=', $start));
        $cases = $base()->select('e.site')->selectRaw('COUNT(DISTINCT e.patient_id) AS people')
            ->selectRaw('SUM(CASE WHEN e.opened_at >= ? THEN 1 ELSE 0 END) AS registrations', [$start])
            ->selectRaw('SUM(CASE WHEN e.closed_at IS NULL OR e.closed_at >= ? THEN 1 ELSE 0 END) AS active_count', [$end])
            ->selectRaw('SUM(CASE WHEN e.closed_at < ? THEN 1 ELSE 0 END) AS closures', [$end])
            ->groupBy('e.site')->get()->keyBy('site');
        $reports = DB::table('report_windows as w')->joinSub($episodes, 'e', 'e.id', '=', 'w.episode_id')
            ->whereIn('e.site', $codes)->whereNull('w.pause_reason')->where('w.due_at', '>=', $start)->where('w.due_at', '<', $end)
            ->leftJoin('check_ins as c', fn ($join) => $join->on('c.window_id', '=', 'w.id')->where('c.received_at', '<=', $asOf))
            ->select('e.site')->selectRaw('COUNT(*) AS due, COUNT(c.id) AS received, COUNT(DISTINCT e.patient_id) AS contributors')
            ->groupBy('e.site')->get()->keyBy('site');
        $tasks = DB::table('follow_ups as f')->join('report_windows as w', 'w.id', '=', 'f.window_id')
            ->joinSub($episodes, 'e', 'e.id', '=', 'w.episode_id')->whereIn('e.site', $codes)->where('f.opened_at', '<', $end)
            // A later check-in can reopen a resolved task. Use the signed evidence
            // visible at the cutoff, not today's mutable resolution timestamp.
            ->leftJoin('check_ins as c', fn ($join) => $join->on('c.window_id', '=', 'w.id')->where('c.received_at', '<', $end))
            ->whereNotExists(fn ($q) => $q->selectRaw('1')->from('care_reviews as r')
                ->whereColumn('r.window_id', 'w.id')->where('r.kind', 'review')->where('r.signed_at', '<', $end)
                ->where(fn ($match) => $match->whereColumn('r.receipt_id', 'c.id')
                    ->orWhere(fn ($none) => $none->whereNull('r.receipt_id')->whereNull('c.id'))))
            ->select('e.site')->selectRaw('COUNT(*) AS pending, COUNT(DISTINCT e.patient_id) AS owners')->groupBy('e.site')->get()->keyBy('site');
        $rows = [];
        foreach ($codes as $code) {
            $c = $cases->get($code);
            $r = $reports->get($code);
            $f = $tasks->get($code);
            $row = self::protect(['new' => (int) ($c->registrations ?? 0), 'active' => (int) ($c->active_count ?? 0), 'closed' => (int) ($c->closures ?? 0),
                'pending' => (int) ($f->pending ?? 0), 'due' => (int) ($r->due ?? 0), 'received' => (int) ($r->received ?? 0)], (int) ($c->people ?? 0));
            if ($r && $r->contributors < self::MINIMUM) {
                $row['due'] = $row['received'] = null;
            }
            if ($f && $f->owners < self::MINIMUM) {
                $row['pending'] = null;
            }
            $rows[$code] = $row;
        }

        return $rows;
    }

    public function build(object $grant, bool $example, string $month, string $region, string $code, CarbonImmutable $at): array
    {
        $sites = $this->sites($grant, $example, $at);
        $start = CarbonImmutable::parse($month.'-01')->startOfDay();
        $end = $start->addMonth()->min($at->addSecond());
        abort_if($region !== '' && ! in_array($region, array_column($sites, 'region'), true), 403);
        $selected = array_filter($sites, fn ($s) => ($region === '' || $s['region'] === $region) && ($code === '' || $s['code'] === $code));
        abort_if($code !== '' && ! $selected, 403);
        $trend = [];
        for ($i = 5; $i >= 0; $i--) {
            $period = $start->subMonths($i);
            $until = $period->addMonth()->min($at->addSecond());
            $roster = array_filter($selected, fn ($s) => $s['opens'] <= $until->subSecond()->toDateString()
                && (empty($s['retired']) || $s['retired'] > $period->toDateTimeString()));
            $local = $example ? [] : $this->local($roster, $period, $until, $at);
            $rows = [];
            foreach ($roster as $s) {
                $raw = $example ? $this->example($s['code'], $period) : $local[$s['code']];
                $rows[] = ['code' => $s['code'], 'region' => $s['region']] + self::total([$raw]);
            }
            $trend[] = ['period' => $period->format('Y-m'), 'sites' => count($rows)] + self::total($rows);
        }
        $areas = [];
        foreach (array_unique(array_column($rows, 'region')) as $key) {
            $group = array_filter($rows, fn ($s) => $s['region'] === $key);
            $areas[] = ['region' => $key, 'sites' => count($group)] + self::total($group);
        }

        return ['source' => $example ? 'example' : 'local', 'month' => $month, 'region' => $region, 'site' => $code, 'sites' => $sites,
            'rows' => $rows, 'regions' => $areas, 'trend' => $trend, 'summary' => end($trend), 'asOf' => $at->toDateTimeString(),
            'cutoff' => $end->subSecond()->toDateTimeString(), 'partial' => $end < $start->addMonth(), 'revision' => self::REVISION];
    }
}

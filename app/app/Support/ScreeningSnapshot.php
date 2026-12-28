<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class ScreeningSnapshot
{
    private const COUNTS = ['listed', 'screened', 'review', 'overdue', 'declined'];

    // Registration cohorts use the registering site and the last event before each cutoff.
    public function build(array $programme, CarbonImmutable $now): array
    {
        $example = $programme['source'] === 'example';
        $trend = [];
        $history = [];
        foreach ($programme['trend'] as $point) {
            $start = CarbonImmutable::parse($point['period'].'-01');
            $end = $start->addMonth()->min($now->addSecond());
            $sites = array_values(array_filter($programme['sites'], fn ($s) => (! $programme['site'] || $programme['site'] === $s['code']) && (! $programme['region'] || $programme['region'] === $s['region']) && $s['opens'] <= $end->subSecond()->toDateString() && (empty($s['retired']) || $s['retired'] > $start->toDateTimeString())));
            $codes = array_column($sites, 'code');
            $local = $example ? [] : $this->cohort($codes, $start, $end);
            $rows = [];
            foreach ($codes as $code) {
                $counts = $example ? $this->example($code, $start) : ($local[$code] ?? array_fill_keys(self::COUNTS, 0));
                $rows[] = ['code' => $code] + $this->rate($counts);
            }
            $total = [];
            $history[$point['period']] = array_column($rows, null, 'code');
            foreach (self::COUNTS as $key) {
                $values = array_column($rows, $key);
                $total[$key] = ! $rows || in_array(null, $values, true) ? null : array_sum($values);
            }
            $trend[] = ['period' => $point['period']] + $this->rate($total);
        }

        return ['rows' => $rows, 'trend' => $trend, 'summary' => end($trend), 'history' => $history];
    }

    private function rate(array $counts): array
    {
        return $counts + ['coverage' => $counts['listed'] ? round($counts['screened'] * 100 / $counts['listed'], 1) : null];
    }

    private function example(string $code, CarbonImmutable $start): array
    {
        $base = ['TRP-01' => 236, 'BEN-01' => 187, 'MIS-01' => 144, 'DER-01' => 89, 'SEB-01' => 103, 'KUF-01' => 66][$code];
        $n = $base + $start->month * 7;
        $listed = $base + ($n % 31);
        $screened = (int) floor($listed * (0.58 + ($n % 33) / 100));
        $review = (int) floor($screened / 6);
        $declined = (int) floor(($listed - $screened) / 4);
        $overdue = (int) floor(($listed - $screened - $declined) * 0.47);

        return compact('listed', 'screened', 'review', 'declined', 'overdue');
    }

    private function cohort(array $codes, CarbonImmutable $start, CarbonImmutable $end): array
    {
        $latest = DB::table('contact_events')->where('created_at', '<', $end)->groupBy('contact_id')->selectRaw('contact_id, MAX(revision) as revision');
        $data = DB::table('case_contacts as c')->joinSub($latest, 'v', 'v.contact_id', '=', 'c.id')
            ->join('contact_events as a', fn ($j) => $j->on('a.contact_id', '=', 'c.id')->on('a.revision', '=', 'v.revision'))
            ->whereIn('c.site', $codes)->where('c.created_at', '>=', $start)->where('c.created_at', '<', $end)
            ->select('c.site')->groupBy('c.site')
            ->selectRaw("COUNT(*) AS listed, COUNT(DISTINCT c.episode_id) AS cases_count,
 SUM(CASE WHEN a.status IN ('completed','review') THEN 1 ELSE 0 END) AS screened,
 SUM(CASE WHEN a.status='review' THEN 1 ELSE 0 END) AS review,
 SUM(CASE WHEN a.status='declined' THEN 1 ELSE 0 END) AS declined,
 SUM(CASE WHEN a.due < ? THEN 1 ELSE 0 END) AS overdue", [$end->subSecond()->toDateString()])->get();
        $out = [];
        foreach ($data as $row) {
            $counts = array_map('intval', array_intersect_key((array) $row, array_flip(self::COUNTS)));
            $unscreened = $counts['listed'] - $counts['screened'] - $counts['declined'];
            $open = $unscreened + $counts['review'];
            $cells = [...array_values($counts), $row->cases_count, $unscreened, $counts['screened'] - $counts['review'], $open - $counts['overdue']];
            $small = array_filter($cells, fn ($n) => $n > 0 && $n < 5);
            $out[$row->site] = $small ? array_fill_keys(self::COUNTS, null) : $counts;
        }

        return $out;
    }
}

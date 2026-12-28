<?php

namespace App\Http\Controllers;

use App\Support\ProgrammeSnapshot;
use App\Support\ScreeningSnapshot;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class AnalyticsController extends Controller
{
    public function __invoke(Request $request)
    {
        $g = $request->attributes->get('grant');
        abort_unless(in_array($g->role, ['NM', 'RC', 'FM'], true), 403);
        $source = $request->query('source', $g->role === 'FM' ? 'local' : 'example');
        abort_unless(in_array($source, ['local', 'example'], true), 422);
        $example = $source === 'example';
        abort_if($example && $g->role === 'FM', 403);
        $now = CarbonImmutable::now()->startOfSecond();
        $last = $example ? CarbonImmutable::parse('2026-11-01') : $now->startOfMonth();
        $months = array_map(fn ($i) => $last->subMonths($i)->format('Y-m'), range(0, 11));
        $month = $request->query('month', $months[0]);
        $region = $request->query('region', '');
        $site = $request->query('site', '');
        abort_unless(is_string($region) && is_string($site) && in_array($month, $months, true), 422);
        $snapshot = DB::transaction(function () use ($g, $example, $month, $region, $site, $now) {
            $data = (new ProgrammeSnapshot)->build($g, $example, $month, $region, $site, $now);
            $data['screening'] = (new ScreeningSnapshot)->build($data, $now);

            return $data;
        });
        $snapshot['months'] = $months;
        $snapshot['scope'] = $g->role;
        $snapshot['id'] = strtoupper(substr(hash('sha256', json_encode($snapshot, JSON_THROW_ON_ERROR)), 0, 12));

        return Inertia::render('Analytics', ['snapshot' => $snapshot]);
    }
}

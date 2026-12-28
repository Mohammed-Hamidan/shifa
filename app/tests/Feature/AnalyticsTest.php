<?php

namespace Tests\Feature;

use App\Support\Treatment;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class AnalyticsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->travelTo(Carbon::parse('2026-12-28 12:00'));
        $this->seed();
    }

    private function enter(string $handle): void
    {
        if (auth()->check()) {
            $this->post('/logout');
        }
        $this->post('/demo', compact('handle'))->assertRedirect('/');
    }

    private function snapshot(string $url): array
    {
        $response = $this->get($url)->assertOk()->assertDontSee('LY-1301')->assertDontSee('Demo 01');

        return $response->viewData('page')['props']['snapshot'];
    }

    public function test_consistent_weighted_totals_and_trend(): void
    {
        $this->enter('national');
        $s = $this->snapshot('/');
        $this->assertSame('example', $s['source']);
        $this->assertCount(6, $s['rows']);
        $this->assertSame(10000, $s['summary']['due']);
        $this->assertSame(8600, $s['summary']['received']);
        $this->assertEquals(86, $s['summary']['coverage']);
        $this->assertEquals($s['summary'], end($s['trend']));
        foreach (['new', 'active', 'closed', 'due', 'received', 'pending'] as $key) {
            $this->assertSame($s['summary'][$key], array_sum(array_column($s['regions'], $key)));
        }
        $west = $this->snapshot('/analytics?region=West');
        $this->assertCount(2, $west['rows']);
        $this->assertSame(4700, $west['summary']['due']);
        $this->assertEquals(87.6, $west['summary']['coverage']);
        $site = $this->snapshot('/analytics?site=TRP-01&month=2025-12');
        $this->assertCount(1, $site['rows']);
        $this->assertSame('2025-07', $site['trend'][0]['period']);
        $this->get('/analytics?region=West&site=BEN-01')->assertForbidden();
        $this->get('/analytics?month=2035-04')->assertStatus(422);
    }

    public function test_scoped_access_and_no_cross_site_values(): void
    {
        $this->get('/analytics')->assertRedirect('/login');
        foreach (['officer', 'admin', 'patient', 'clinician'] as $handle) {
            $this->enter($handle);
            $this->get('/analytics')->assertForbidden();
        }
        $this->enter('regional');
        $this->get('/analytics')->assertOk()->assertDontSee('BEN-01')->assertDontSee('SEB-01');
        $this->get('/analytics?source=local&region=East')->assertForbidden();
        $this->get('/analytics?site=BEN-01')->assertForbidden();
        $this->enter('manager');
        $this->get('/analytics?source=example')->assertForbidden();
        $this->get('/analytics?site=BEN-01')->assertForbidden();
        // The shared workspace switcher lists both grants. Only one can supply the dashboard.
        $snapshot = $this->snapshot('/analytics');
        $this->assertSame(['TRP-01'], array_column($snapshot['sites'], 'code'));
        $this->assertSame(['TRP-01'], array_column($snapshot['rows'], 'code'));
    }

    public function test_live_suppression_in_all_projections(): void
    {
        $this->enter('national');
        $s = $this->snapshot('/analytics?source=local');
        $this->assertTrue($s['partial']);
        $this->assertNull($s['summary']['active']);
        $this->assertNull($s['summary']['coverage']);
        $this->assertNull($s['summary']['due']);
        $this->assertNull($s['trend'][5]['new']);
        $this->assertNull(collect($s['regions'])->firstWhere('region', 'West')['active']);
        $this->assertSame(0, collect($s['regions'])->firstWhere('region', 'East')['due']);
        $s = $this->snapshot('/analytics?source=local&month=2026-11');
        $this->assertFalse($s['partial']);
        $this->assertSame(0, $s['summary']['new']);
        $this->assertNull($s['summary']['coverage']);
    }

    public function test_local_due_counts_exclude_pauses_future_and_duplicate_reports(): void
    {
        $actor = DB::table('users')->where('handle', 'clinician')->value('id');
        foreach (DB::table('patients')->where('facility', 'BEN-01')->get() as $person) {
            $id = Treatment::open($person, $actor, '2026-12-01 10:00:00');
            Treatment::sign(DB::table('episodes')->find($id), [
                'source' => 'Fixture', 'source_date' => '2026-12-01', 'instructions' => 'Fixture', 'starts' => '2026-12-01', 'until' => '2026-12-31',
                'pause' => '2026-12-03', 'pause_reason' => 'fixture',
            ], $actor);
            $window = DB::table('report_windows')->where('episode_id', $id)->where('day', '2026-12-01')->value('id');
            DB::table('check_ins')->insert(['id' => (string) Str::uuid(), 'reporter' => $actor, 'window_id' => $window, 'received_at' => '2026-12-01 11:00:00', 'response' => 'needs_help']);
        }
        $this->enter('national');
        $s = $this->snapshot('/analytics?source=local&site=BEN-01');
        $this->assertSame(6, $s['summary']['active']);
        $this->assertSame(6, $s['summary']['new']);
        $this->assertSame(156, $s['summary']['due']);
        $this->assertSame(6,$s['summary']['received']);
        $this->assertEquals(3.8,$s['summary']['coverage']);
    }
}

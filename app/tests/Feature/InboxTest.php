<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class InboxTest extends TestCase
{
    use RefreshDatabase;

    private const PREF = ['daily' => true, 'appointments' => true, 'quiet' => true, 'start' => '22:00', 'end' => '08:00'];

    private function enter(string $handle): void
    {
        if (auth()->check()) {
            $this->post('/logout');
        }
        $this->post('/demo', compact('handle'))->assertRedirect('/');
        $this->withHeader('X-Workspace', session('context'));
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->travelTo(now()->setDate(2026, 12, 28)->setTime(12, 0));
        $this->seed();
    }

    private function inbox()
    {
        return $this->get('/notifications')->assertOk()->viewData('page')['props'];
    }

    public function test_consent_quiet_boundaries_and_withdrawal(): void
    {
        $this->enter('patient');
        $this->assertEquals(0, $this->inbox()['unread']);
        $this->post('/notifications/settings', ['end' => '22:00'] + self::PREF)->assertSessionHasErrors('end');
        $this->post('/notifications/settings', self::PREF)->assertRedirect('/notifications');
        $this->assertEquals(1, $this->inbox()['unread']);
        foreach ([['07:59', 0], ['08:00', 1], ['21:59', 1], ['22:00', 0]] as [$hour,$count]) {
            $this->travelTo(today()->setTimeFromTimeString($hour));
            $this->assertEquals($count, $this->inbox()['unread']);
        }
        $this->travelTo(today()->setTime(12, 0));
        $this->post('/notifications/settings', ['daily' => false] + self::PREF);
        $this->assertEquals(0, $this->inbox()['unread']);
    }

    public function test_visit_cancellation_and_daily_completion_remove_items(): void
    {
        $this->enter('patient');
        $this->post('/notifications/settings', self::PREF);
        $patient = DB::table('assignments')->where('id', session('grant'))->value('patient_id');
        $visit = (string) Str::uuid();
        DB::table('visits')->insert(['id' => $visit, 'patient_id' => $patient, 'visit_date' => today()->addDay()->toDateString()]);
        $page = $this->inbox();
        $this->assertEquals(2, $page['unread']);
        $token = collect($page['notices'])->firstWhere('kind', 'visit')['id'];
        DB::table('visits')->where('id', $visit)->update(['status' => 'cancelled']);
        $this->post('/notifications/read', ['ids' => [$token]])->assertNotFound();
        $window = DB::table('report_windows as w')->join('episodes as e', 'e.id', '=', 'w.episode_id')->where('patient_id', $patient)->where('day', today()->toDateString())->value('w.id');
        $this->post('/check-ins', ['window' => $window, 'response' => 'needs_help', 'event' => (string) Str::uuid()])->assertRedirect('/');
        $this->assertEquals(0, $this->inbox()['unread']);
        $this->enter('officer');
        $this->assertContains('help', collect($this->inbox()['notices'])->pluck('kind')->all());
    }

    public function test_reads_are_idempotent_and_isolated(): void
    {
        $this->enter('officer');
        $this->post('/notifications/settings', self::PREF)->assertForbidden();
        $page = $this->inbox();
        $ids = collect($page['notices'])->pluck('id')->all();
        $this->assertNotEmpty($ids);
        $open = DB::table('follow_ups')->whereNull('resolved_at')->count();
        for ($i = 0; $i < 2; $i++) {
            $this->post('/notifications/read', compact('ids'))->assertRedirect('/notifications');
        }
        $this->assertDatabaseCount('notice_reads', count($ids));
        $this->assertEquals(0, $this->inbox()['unread']);
        $this->assertEquals($open, DB::table('follow_ups')->whereNull('resolved_at')->count());
        $grant = DB::table('assignments')->where('user_id', auth()->id())->where('site', 'BEN-01')->value('id');
        $this->post('/workspaces', compact('grant'))->assertRedirect('/');
        $this->withHeader('X-Workspace', session('context'));
        $this->post('/notifications/read', compact('ids'))->assertNotFound();
        $this->assertEmpty(array_intersect($ids, collect($this->inbox()['notices'])->pluck('id')->all()));
        $this->enter('clinician');
        $this->post('/notifications/read', compact('ids'))->assertNotFound();
        $this->assertEquals(count($ids), $this->inbox()['unread']);
        $this->enter('manager');
        $this->assertEquals(0, $this->inbox()['unread']);
        $this->post('/notifications/read',compact('ids'))->assertNotFound();
    }
}

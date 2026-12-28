<?php

namespace Tests\Feature;

use App\Support\Treatment;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class TreatmentTest extends TestCase
{
    use RefreshDatabase;

    private string $id;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->travelTo(Carbon::parse('2026-12-28 12:00:00'));
        $this->seed();
        $this->id = DB::table('episodes')->sole()->id;
    }

    private function enter(string $handle)
    {
        if (auth()->check()) {
            $this->post('/logout');
        }
        $this->post('/demo', compact('handle'))->assertRedirect('/');
        $this->withHeader('X-Workspace', session('context'));
    }

    private function report(int $offset = 0)
    {
        return ['window' => DB::table('report_windows')->where('day', today()->addDays($offset)->toDateString())->value('id'),
            'response' => 'reported', 'event' => (string) Str::uuid()];
    }

    private function plan()
    {
        return ['version' => 1, 'source' => 'Fixture', 'source_date' => '2026-12-28', 'instructions' => 'Example only', 'starts' => '2026-12-28', 'until' => '2026-12-29'];
    }

    public function test_scoped_views_and_separate_signature()
    {
        $this->enter('officer');
        $this->get('/care')->assertOk()->assertSee('LY-1301');
        $this->get('/care/'.$this->id)->assertOk();
        $this->post('/care/'.$this->id.'/plan', $this->plan())->assertForbidden();
        $this->post('/check-ins', $this->report())->assertForbidden();
        $this->enter('admin');
        $this->get('/care')->assertForbidden();
        $this->enter('patient');
        $this->get('/')->assertOk()->assertSee('LY-1301')->assertDontSee('SIM-01');
        $this->get('/care/'.$this->id)->assertForbidden();
        $this->get('/patients')->assertForbidden();
        $this->enter('clinician');
        $grant = DB::table('assignments')->where('handle', 'clinician')->where('site', 'BEN-01')->value('id');
        $this->post('/workspaces', compact('grant'));
        $this->get('/care/'.$this->id)->assertNotFound();
    }

    public function test_plans_and_closure()
    {
        $this->enter('clinician');
        $patient = DB::table('patients')->where('reference', 'LY-1302')->value('id');
        $this->post('/patients/'.$patient.'/cases')->assertRedirect();
        $this->post('/patients/'.$patient.'/cases')->assertSessionHasErrors('care');
        $id = DB::table('episodes')->where('patient_id', $patient)->sole()->id;
        $path = '/care/'.$id;
        $this->post($path.'/plan', ['until' => '2027-05-10'] + $this->plan())->assertSessionHasErrors('care');
        $this->post($path.'/plan', $this->plan())->assertSessionHasNoErrors();
        $this->post($path.'/plan', ['version' => 2] + $this->plan())->assertSessionHasErrors('care');
        $this->assertDatabaseCount('care_plans', 2);
        $window = DB::table('report_windows')->where('episode_id', $id)->sole();
        $this->assertSame('2026-12-29 02:00:00', $window->due_at);
        $this->travel(15)->hours();
        Treatment::sync();
        $this->assertSame(0, Treatment::sync());
        $review = ['basis' => 'Synthetic evidence', 'decision' => 'Example only'];
        $this->post($path.'/outcome', ['version' => 2] + $review)->assertSessionHasNoErrors();
        $outcome = DB::table('care_reviews')->sole()->id;
        $this->post($path.'/close', ['version' => 3, 'review' => $outcome, 'reason' => 'Example'])->assertSessionHasErrors('care');
        $this->post($path.'/review', ['version' => 3, 'window' => $window->id] + $review)->assertSessionHasNoErrors();
        $this->post($path.'/close', ['version' => 4, 'review' => $outcome, 'reason' => 'Example'])->assertSessionHasErrors('care');
        $this->post($path.'/outcome', ['version' => 4] + $review)->assertSessionHasNoErrors();
        $outcome = DB::table('care_reviews')->where('case_version', 5)->value('id');
        $this->post($path.'/close', ['version' => 5, 'review' => $outcome, 'reason' => 'Example'])->assertSessionHasNoErrors();
        $this->assertNotNull(DB::table('episodes')->find($id)->closed_at);
        $this->post('/patients/'.$patient.'/cases')->assertSessionHasNoErrors();
        $this->assertDatabaseCount('episodes', 3);
    }

    public function test_receipts_pauses_and_help()
    {
        $this->enter('patient');
        $this->post('/check-ins', $this->report(-3))->assertSessionHasErrors('care');
        $this->post('/check-ins', $this->report(1))->assertSessionHasErrors('care');
        $event = ['response' => 'needs_help'] + $this->report();
        $this->post('/check-ins', $event)->assertSessionHasNoErrors();
        $this->post('/check-ins', $event)->assertSessionHasNoErrors();
        $this->post('/check-ins', ['response' => 'reported'] + $event)->assertSessionHasErrors('care');
        $this->assertDatabaseCount('check_ins', 2);
        $this->assertDatabaseHas('follow_ups', ['window_id' => $event['window'], 'trigger_code' => 'help']);
        $this->assertDatabaseCount('follow_ups', 3);
        $this->enter('clinician');
        $this->post('/care/'.$this->id.'/outcome', ['version' => 1, 'basis' => 'Example', 'decision' => 'Review'])->assertSessionHasErrors('care');
    }

    public function test_late_receipt_reopens_review_without_duplicate()
    {
        $event = $this->report(-2);
        $this->enter('clinician');
        $this->post('/care/'.$this->id.'/review', ['window' => $event['window'], 'version' => 1, 'basis' => 'No report', 'decision' => 'Example'])->assertSessionHasNoErrors();
        $this->enter('patient');
        $this->post('/check-ins', $event)->assertSessionHasNoErrors();
        $this->assertDatabaseHas('follow_ups', ['window_id' => $event['window'], 'resolved_at' => null]);
        $this->assertDatabaseCount('care_reviews',1);
        $this->assertDatabaseCount('follow_ups',2);
    }
}

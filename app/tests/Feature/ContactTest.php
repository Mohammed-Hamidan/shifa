<?php

namespace Tests\Feature;

use App\Support\Treatment;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ContactTest extends TestCase
{
    use RefreshDatabase;

    private string $case;

    private function enter(string $handle, bool $east = false): void
    {
        if (auth()->check()) {
            $this->post('/logout');
        }
        $this->post('/demo', compact('handle'))->assertRedirect('/');
        $this->withHeader('X-Workspace', session('context'));
        if ($east) {
            $grant = DB::table('assignments')->where('user_id', auth()->id())->where('site', 'BEN-01')->value('id');
            $this->post('/workspaces', compact('grant'))->assertRedirect('/');
            $this->withHeader('X-Workspace', session('context'));
        }
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->travelTo(now()->setDate(2026, 12, 28)->setTime(12, 0));
        $this->seed();
        $this->case = DB::table('episodes')->sole()->id;
        $this->enter('officer');
    }

    private function data(): array
    {
        return ['episode_id' => $this->case, 'token' => 'ZX-789', 'setting' => 'household', 'confirmed' => true, 'due' => today()->toDateString()];
    }

    private function register(): string
    {
        $this->post('/contacts', $this->data())->assertSessionHasNoErrors();

        return '/contacts/'.DB::table('case_contacts')->where('episode_id', $this->case)->sole()->id.'/';
    }

    private function atlas(string $query = 'source=local'): array
    {
        return $this->get('/analytics?'.$query)->assertOk()->assertDontSee('ZX-789')->assertDontSee('private_note')->assertDontSee('LY-1301')->viewData('page')['props']['snapshot']['screening'];
    }

    public function test_registration_consent_scheduling_clinician_signoff_and_stale_writes(): void
    {
        $this->post('/contacts', ['confirmed' => false] + $this->data())->assertSessionHasErrors('confirmed');
        $this->post('/contacts', ['due' => '2026-12-10'] + $this->data())->assertSessionHasErrors('due');
        $url = $this->register();
        $this->post('/contacts', ['token' => 'zx-789'] + $this->data())->assertSessionHasErrors(['contact' => 'duplicate']);
        $this->get('/notifications')->assertSee('contactDue')->assertDontSee('ZX-789');
        $this->post($url.'attempt', ['revision' => 1, 'due' => '2026-12-30'])->assertSessionHasNoErrors();
        $this->get('/notifications')->assertDontSee('contactDue');
        $this->post($url.'scheduled', ['revision' => 1] + $this->data())->assertSessionHasErrors('contact');
        $this->post($url.'scheduled', ['revision' => 2, 'confirmed' => false] + $this->data())->assertSessionHasErrors('confirmed');
        $this->post($url.'scheduled', ['revision' => 2] + $this->data())->assertSessionHasNoErrors();
        $this->post($url.'screened', ['revision' => 3])->assertForbidden();
        $this->enter('clinician');
        $this->post($url.'review', ['revision' => 3, 'note' => 'private_note'] + $this->data())->assertSessionHasNoErrors();
        $this->post($url.'reschedule', ['revision' => 4, 'due' => '2026-12-31'])->assertSessionHasNoErrors();
        $this->post($url.'completed', ['revision' => 5, 'note' => 'signed'])->assertSessionHasNoErrors();
        $this->post($url.'attempt', ['revision' => 6])->assertSessionHasErrors('contact');
        $this->assertDatabaseHas('case_contacts', ['status' => 'completed', 'due' => null, 'revision' => 6]);
        $this->assertDatabaseCount('contact_events', 6);
        $this->get('/contacts')->assertSee('private_note')->assertSee('ZX-789');
    }

    public function test_decline_and_site_isolation(): void
    {
        $url = $this->register();
        $this->enter('clinician', true);
        $this->get('/contacts')->assertDontSee('ZX-789');
        $this->get('/notifications')->assertDontSee('contactDue');
        $this->post($url.'scheduled', ['revision' => 1] + $this->data())->assertNotFound();
        $this->post('/contacts', $this->data())->assertNotFound();
        $this->enter('officer');
        $this->post($url.'declined', ['revision' => 1, 'note' => 'private_note'])->assertSessionHasNoErrors();
        $this->post($url.'scheduled', ['revision' => 2] + $this->data())->assertSessionHasErrors('contact');
        $this->get('/notifications')->assertDontSee('contactDue');
        foreach (['patient', 'manager', 'admin', 'national', 'regional', 'analyst', 'lab', 'pharmacist'] as $handle) {
            $this->enter($handle);
            $this->get('/contacts')->assertForbidden();
            $this->post('/contacts', $this->data())->assertForbidden();
        }
    }

    public function test_small_groups_and_dependent_totals_stay_hidden(): void
    {
        $this->register();
        $this->enter('national');
        $s = $this->atlas();
        $this->assertNull($s['summary']['listed']);
        $this->assertNull($s['trend'][5]['coverage']);
        $this->assertNull(collect($s['rows'])->firstWhere('code', 'TRP-01')['listed']);
        $this->assertEquals(0, $this->atlas('source=local&site=BEN-01')['summary']['listed']);
        $this->enter('manager');
        $this->assertNull($this->atlas()['summary']['listed']);
        $this->get('/analytics?source=example')->assertForbidden();
    }

    public function test_month_end_cohorts_preserve_the_original_state(): void
    {
        $this->enter('clinician');
        $urls = [];
        foreach (DB::table('patients')->where('facility', 'TRP-01')->whereNotIn('id', DB::table('episodes')->select('patient_id'))->limit(5)->get() as $p) {
            $this->case = Treatment::open($p, auth()->id());
            $url = $this->register();
            $this->post($url.'scheduled', ['revision' => 1] + $this->data())->assertSessionHasNoErrors();
            $urls[] = $url;
        }
        $this->travel(6)->days();
        foreach ($urls as $url) {
            $this->post($url.'screened', ['revision' => 2, 'confirmed' => true, 'note' => 'private_note'])->assertSessionHasNoErrors();
        }
        $this->enter('national');
        $s = $this->atlas('source=local&month=2026-12')['summary'];
        $this->assertEquals(5, $s['listed']);
        $this->assertEquals(5, $s['overdue']);
        $this->assertEquals(0, $s['screened']);
        $this->assertEquals($s, $this->atlas()['trend'][4]);
    }

    public function test_map_scope_and_weighted_rates(): void
    {
        $this->enter('national');
        $s = $this->atlas('source=example');
        $this->assertCount(6, $s['rows']);
        $this->assertCount(6, $s['trend']);
        $this->assertSame($s['summary'], $s['trend'][5]);
        $this->assertEquals(round(100 * array_sum(array_column($s['rows'], 'screened')) / array_sum(array_column($s['rows'], 'listed')), 1), $s['summary']['coverage']);
        $this->enter('regional');
        $this->assertEqualsCanonicalizing(['TRP-01', 'MIS-01'],array_column($this->atlas('source=example')['rows'],'code'));
        $this->get('/analytics?source=example&site=BEN-01')->assertForbidden();
    }
}

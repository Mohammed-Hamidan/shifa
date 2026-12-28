<?php

namespace Tests\Feature;

use App\Models\Patient;
use App\Models\Visit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExampleTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
    }

    public function test_guest_and_local_session(): void
    {
        $this->get('/patients')->assertRedirect('/login');
        $this->post('/demo')->assertRedirect('/');
        $this->get('/')->assertOk();
        $this->post('/logout')->assertRedirect('/login');
        $this->assertGuest();
    }

    public function test_remote_access_is_disabled(): void
    {
        $this->withServerVariables(['REMOTE_ADDR' => '192.0.2.5'])->post('/demo')->assertNotFound();
        $this->assertGuest();
    }

    public function test_facility_isolation(): void
    {
        $patient = Patient::where('facility', 'BEN-01')->firstOrFail();
        $this->post('/demo')->assertRedirect('/');
        $this->withHeader('X-Workspace', session('context'));
        $this->get('/patients')->assertOk()->assertDontSee($patient->reference);
        $this->get('/patients/'.$patient->id)->assertNotFound();
        $this->patch('/visits/'.$patient->visits()->first()->id, ['status' => 'cancelled'])->assertNotFound();
        $this->assertDatabaseCount('workspace_events', 0);
    }

    public function test_create_edit_and_stale_write(): void
    {
        $this->post('/demo')->assertRedirect('/');
        $this->withHeader('X-Workspace', session('context'));
        $fields = ['alias' => 'Test record', 'birth_year' => 1997, 'sex' => 'U', 'facility' => 'OTHER'];
        $this->post('/patients', $fields)->assertRedirect();
        $patient = Patient::where('alias', 'Test record')->sole();
        $this->assertSame('TRP-01', $patient->facility);
        $url = '/patients/'.$patient->id;
        $this->put($url, ['alias' => 'Updated', 'version' => 1] + $fields)->assertRedirect($url);
        $this->put($url, ['version' => 1] + $fields)->assertSessionHasErrors('version');
        $this->assertSame('Updated', $patient->refresh()->alias);
        $this->assertDatabaseCount('workspace_events', 2);
    }

    public function test_appointment_state_machine(): void
    {
        $this->post('/demo')->assertRedirect('/');
        $this->withHeader('X-Workspace', session('context'));
        $patient = Patient::first();
        $url = '/patients/'.$patient->id.'/visits';
        $fields = ['visit_date' => today()->addMonth()->toDateString()];
        $this->post($url, $fields)->assertRedirect();
        $this->post($url, $fields)->assertSessionHasErrors('visit_date');
        $url = '/visits/'.Visit::where($fields)->sole()->id;
        $this->patch($url, ['status' => 'completed'])->assertSessionHasErrors('status');
        $this->patch($url, ['status' => 'cancelled'])->assertRedirect();
        $this->patch($url, ['status' => 'cancelled'])->assertSessionHasErrors('status');
        $this->assertDatabaseCount('workspace_events', 2);
    }
}

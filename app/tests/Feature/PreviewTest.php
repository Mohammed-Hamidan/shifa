<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class PreviewTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
    }

    public function test_staging_blocks_demo_wrong_host_plain_remote_and_debug(): void
    {
        app()->instance('env', 'staging');
        config(['shifa.preview' => true, 'app.debug' => false, 'session.driver' => 'database', 'session.encrypt' => true, 'session.secure' => true, 'session.http_only' => true, 'app.url' => 'https://preview.example.org']);
        $this->withServerVariables(['REMOTE_ADDR' => '192.0.2.5']);
        $this->get('https://preview.example.org/login')->assertOk()->assertHeader('X-Frame-Options', 'DENY')->assertHeader('X-Robots-Tag', 'noindex, nofollow');
        $this->post('https://preview.example.org/demo', ['handle' => 'admin', '_token' => session()->token()])->assertNotFound();
        $this->assertGuest();
        $this->get('https://other.example.org/login')->assertNotFound();
        $this->get('http://preview.example.org/login')->assertNotFound();
        config(['session.secure' => false]);
        $this->get('https://preview.example.org/login')->assertNotFound();
        config(['session.secure' => true, 'app.debug' => true]);
        $this->get('https://preview.example.org/login')->assertNotFound();
    }

    public function test_patient_only_receives_linked_visits_and_current_plan(): void
    {
        $this->post('/demo', ['handle' => 'patient'])->assertRedirect('/');
        $id = DB::table('assignments')->where('id', session('grant'))->value('patient_id');
        $day = today()->addDays(15)->toDateString();
        DB::table('visits')->insert(['id' => (string) Str::uuid(), 'patient_id' => $id, 'visit_date' => $day, 'status' => 'scheduled']);
        $props = $this->get('/')->assertOk()->viewData('page')['props'];
        $this->assertSame([$day], collect($props['appointments'])->all());
        if (DB::table('report_windows')->where('day', today()->toDateString())->exists()) {
            $this->assertNotEmpty($props['plan']->instructions);
            DB::table('report_windows')->where('day', today()->toDateString())->update(['pause_reason' => 'pause']);
            $this->assertNull($this->get('/')->viewData('page')['props']['plan']);
        }
    }
}

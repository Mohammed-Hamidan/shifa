<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class DirectoryTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        $this->seed();
    }

    private function asDemo(string $handle): void
    {
        if (auth()->check()) {
            $this->post('/logout');
        }
        $this->post('/demo', compact('handle'))->assertRedirect('/');
        $this->withHeader('X-Workspace', session('context'));
    }

    public function test_switch_rechecks_scope_and_rejects_stale_form(): void
    {
        $this->asDemo('officer');
        $other = DB::table('assignments')->where('handle', 'admin')->value('id');
        $this->post('/workspaces', ['grant' => $other])->assertForbidden();
        $east = DB::table('assignments')->where('handle', 'officer')->where('site', 'BEN-01')->value('id');
        $this->post('/workspaces', ['grant' => $east])->assertRedirect('/');
        $this->get('/patients')->assertOk()->assertSee('BE-2001')->assertDontSee('LY-1301');
        $this->post('/patients', ['alias' => 'stale', 'birth_year' => 1980, 'sex' => 'U'])->assertRedirect();
        $this->assertDatabaseMissing('patients', ['alias' => 'stale']);
        DB::table('assignments')->where('id', $east)->update(['ends' => today()->toDateString()]);
        $this->get('/patients')->assertRedirect('/workspaces');
        $this->get('/workspaces')->assertDontSee('BEN-01');
    }

    public function test_admin_and_manager_do_not_receive_charts(): void
    {
        foreach (['admin', 'manager', 'regional', 'national'] as $name) {
            $this->asDemo($name);
            $this->get('/')->assertOk()->assertDontSee('LY-1301');
            $this->get('/patients')->assertForbidden();
            $this->get('/appointments')->assertForbidden();
            $this->post('/patients', [])->assertForbidden();
        }
    }

    public function test_facility_approval_and_effective_date(): void
    {
        $this->asDemo('regional');
        $this->post('/directory/propose', ['code' => 'TEST-22', 'en' => 'Example', 'ar' => 'تجربة', 'service' => 'clinic', 'opens' => today()->addDay()->toDateString()])->assertRedirect('/');
        $body = ['target' => 'TEST-22', 'reason' => 'reviewed'];
        $this->post('/directory/approve', $body)->assertForbidden();
        $this->asDemo('national');
        $this->post('/directory/approve', $body)->assertRedirect('/');
        $this->assertDatabaseHas('facilities', ['state' => 'active', 'code' => 'TEST-22']);
        $this->asDemo('admin');
        $this->post('/directory/request', $this->fields('TEST-22'))->assertSessionHasErrors('access');
        $this->asDemo('national');
        $this->post('/directory/retire', ['target' => 'TRP-01', 'reason' => 'check'])->assertSessionHasErrors('access');
    }

    private function fields(string $site = 'TRP-01'): array
    {
        return ['handle' => 'example01', 'site' => $site, 'role' => 'HO', 'starts' => today()->toDateString(), 'ends' => today()->addMonth()->toDateString()];
    }

    public function test_expired_invitation_cannot_be_used_and_does_not_block_a_new_request(): void
    {
        $this->asDemo('manager');
        $this->post('/directory/request', $this->fields())->assertRedirect('/');
        $id = DB::table('assignments')->where('handle', 'example01')->value('id');
        $this->asDemo('admin');
        $this->post('/directory/accept', ['target' => $id, 'reason' => 'verified'])->assertSessionHas('inertia.flash_data.issued');
        $token = session('inertia.flash_data.issued');
        $this->post('/logout');
        $this->travel(25)->hours();
        $this->post('/activate', ['token' => $token, 'password' => 'local-demo-pass'])->assertSessionHasErrors('access');
        $this->assertGuest();
        $this->asDemo('manager');
        $this->post('/directory/request', $this->fields())->assertSessionHasNoErrors()->assertRedirect('/');
        $this->assertDatabaseHas('assignments', ['handle' => 'example01', 'state' => 'pending']);
    }

    public function test_invitation_is_independent_single_use_and_revocable(): void
    {
        $this->asDemo('manager');
        $this->post('/directory/request', $this->fields('BEN-01'))->assertForbidden();
        $this->asDemo('admin');
        $this->post('/directory/request', $this->fields())->assertRedirect('/');
        $id = DB::table('assignments')->where('handle', 'example01')->value('id');
        $decision = ['target' => $id, 'reason' => 'verified'];
        $this->post('/directory/accept', $decision)->assertForbidden();
        $this->asDemo('reviewer');
        $this->post('/directory/accept', $decision)->assertSessionHas('inertia.flash_data.issued');
        $code = session('inertia.flash_data.issued');
        $this->post('/logout');
        $credentials = ['password' => 'example-only-123', 'token' => $code];
        $this->post('/activate', $credentials)->assertSessionHasNoErrors()->assertRedirect('/');
        $this->assertAuthenticated();
        $this->assertNotNull(session('grant'));
        $this->get('/patients')->assertOk();
        $this->post('/logout');
        $this->post('/activate', $credentials)->assertSessionHasErrors('access');
        $this->post('/login', ['handle' => 'example01', 'password' => $credentials['password']])->assertRedirect('/');
        $this->get('/patients')->assertOk();
        $this->asDemo('admin');
        $this->post('/directory/revoke', $decision)->assertRedirect('/');
        $this->post('/logout');
        $this->post('/login', ['handle' => 'example01', 'password' => $credentials['password']])->assertRedirect('/workspaces');
        $this->get('/patients')->assertRedirect('/workspaces');
    }

    public function test_revoked_session_is_denied_on_next_request(): void
    {
        $this->asDemo('officer');
        DB::table('staff_sessions')->where('id', session('device'))->update(['revoked' => now()]);
        $this->get('/patients')->assertRedirect('/login');
        $this->assertGuest();
    }

    public function test_disable_and_reenable(): void
    {
        $this->asDemo('admin');
        $data = ['target' => User::where('handle', 'officer')->value('id'), 'reason' => 'test case'];
        $this->post('/directory/disable', $data)->assertRedirect('/');
        $this->post('/logout');
        $this->post('/demo')->assertSessionHasErrors('access');
        $this->asDemo('reviewer');
        $this->post('/directory/enable',$data)->assertRedirect('/');
        $this->asDemo('officer');
    }
}

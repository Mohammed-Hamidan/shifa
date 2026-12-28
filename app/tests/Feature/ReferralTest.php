<?php

namespace Tests\Feature;

use App\Support\ProgrammeSnapshot;
use App\Support\Treatment;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ReferralTest extends TestCase
{
    use RefreshDatabase;

    private string $patient;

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
        $this->patient = DB::table('patients')->where('reference', 'LY-1301')->value('id');
        $this->enter('officer');
    }

    private function payload(string $kind = 'transfer'): array
    {
        return ['patient_id' => $this->patient, 'destination' => 'BEN-01', 'reason' => 'Synthetic referral', 'kind' => $kind, 'confirmed' => true];
    }

    private function requestRef(string $kind = 'transfer'): string
    {
        $this->post('/referrals', $this->payload($kind))->assertSessionHasNoErrors();

        return '/referrals/'.DB::table('referrals')->where('active_patient', $this->patient)->sole()->id.'/';
    }

    private function confirm(): array
    {
        return ['revision' => 2, 'confirmed' => true, 'follow_date' => today()->addDays(1)->toDateString(), 'appointments' => []];
    }

    public function test_transfer_moves_care_only_at_handover_and_preserves_earlier_totals(): void
    {
        $episode = DB::table('episodes')->where('patient_id', $this->patient)->value('id');
        $this->enter('clinician');
        $this->post('/clinical/'.$this->patient.'/consult', array_fill_keys(['history', 'assessment', 'findings', 'plan'], 'priorconsultation'))->assertSessionHasNoErrors();
        $pdf = UploadedFile::fake()->createWithContent('prior.pdf', "%PDF-1.4\n%%EOF");
        $this->post('/clinical/'.$this->patient.'/files', ['title' => 'prior document', 'file' => $pdf])->assertSessionHasNoErrors();
        $file = '/clinical/'.$this->patient.'/files/'.DB::table('chart_files')->sole()->id;
        foreach (DB::table('patients')->where('facility', 'TRP-01')->whereNotIn('id', DB::table('episodes')->select('patient_id'))->limit(6)->get() as $p) {
            Treatment::open($p, auth()->id());
        }
        $at = CarbonImmutable::now();
        $snap = fn () => app(ProgrammeSnapshot::class)->build((object) ['role' => 'NM'], false, '2026-12', '', 'TRP-01', $at)['rows'];
        $before = $snap();
        $this->assertGreaterThan(0, $before[0]['active']);
        $this->travel(1)->minutes();
        $url = $this->requestRef();
        $this->post('/referrals', $this->payload())->assertSessionHasErrors('referral');
        $this->enter('clinician', true);
        $this->post($url.'accepted', ['revision' => 1])->assertForbidden();
        $this->enter('officer', true);
        $this->get('/referrals')->assertOk()->assertSee('Synthetic referral')->assertDontSee('LY-1301')->assertDontSee($this->patient)->assertDontSee('priorconsultation');
        $this->get('/notifications')->assertSee('referral')->assertDontSee('Synthetic referral');
        $this->post($url.'accepted', ['revision' => 1])->assertSessionHasNoErrors();
        $this->get('/clinical/'.$this->patient)->assertNotFound();
        $this->post($url.'transferred', ['appointments' => ['2026-12-31']] + $this->confirm())->assertSessionHasErrors('referral');
        $this->post($url.'transferred', $this->confirm())->assertSessionHasNoErrors();
        $this->post($url.'transferred', $this->confirm())->assertSessionHasErrors('referral');
        $this->get('/care/'.$episode)->assertOk();
        $this->get('/clinical/'.$this->patient)->assertOk()->assertSee('priorconsultation');
        $this->get($file)->assertOk();
        $this->assertSame($before, $snap());
        $this->assertDatabaseHas('episodes', ['id' => $episode, 'site' => 'BEN-01', 'officer' => auth()->id()]);
        $this->assertDatabaseHas('visits', ['patient_id' => $this->patient, 'visit_date' => '2026-12-29', 'status' => 'scheduled']);
        $this->assertDatabaseCount('referral_events', 3);
        $this->enter('officer');
        $this->get('/patients/'.$this->patient)->assertNotFound();
        $this->get($file)->assertNotFound();
        $this->get('/clinical/'.$this->patient)->assertNotFound();
        $this->get('/care/'.$episode)->assertNotFound();
        $this->get('/referrals')->assertDontSee('LY-1301');
        $this->enter('patient');
        $this->get('/')->assertOk()->assertSee('LY-1301')->assertSee('BEN-01');
    }

    public function test_consultation_response_and_rejection_do_not_move_care(): void
    {
        $this->post('/referrals', ['destination' => 'TRP-01'] + $this->payload())->assertSessionHasErrors('referral');
        $this->post('/referrals', ['confirmed' => false] + $this->payload())->assertSessionHasErrors('confirmed');
        $url = $this->requestRef('consult');
        $this->post($url.'accepted', ['revision' => 1])->assertForbidden();
        $this->enter('clinician', true);
        $this->post($url.'accepted', ['revision' => 1])->assertSessionHasNoErrors();
        $this->post($url.'transferred', $this->confirm())->assertSessionHasErrors('referral');
        $this->post($url.'answered', ['revision' => 2, 'note' => 'Signed response'])->assertSessionHasNoErrors();
        $this->enter('officer');
        $this->get('/referrals')->assertSee('Signed response');
        $url = $this->requestRef();
        $this->enter('clinician', true);
        $this->post($url.'rejected', ['revision' => 1])->assertSessionHasErrors('note');
        $this->post($url.'rejected', ['revision' => 1, 'note' => 'Unavailable'])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('patients', ['id' => $this->patient, 'facility' => 'TRP-01']);
        $this->assertDatabaseCount('episode_transfers', 0);
    }

    public function test_open_lab_and_prescription_block_handover_and_withdrawal_is_final(): void
    {
        $this->enter('clinician');
        $this->post('/clinical/'.$this->patient.'/orders', ['test' => 'Demo', 'sample' => 'Synthetic'])->assertSessionHasNoErrors();
        $this->post('/pharmacy/'.$this->patient.'/prescribe', ['medicine_id' => DB::table('medicines')->value('id'), 'instructions' => 'synthetic', 'quantity' => 1, 'valid_until' => '2026-12-31'])->assertSessionHasNoErrors();
        $url = $this->requestRef();
        $this->enter('officer', true);
        $this->post($url.'accepted', ['revision' => 1])->assertSessionHasNoErrors();
        $this->post($url.'transferred', $this->confirm())->assertSessionHasErrors(['referral' => 'lab']);
        DB::table('lab_orders')->update(['status' => 'verified']);
        $this->post($url.'transferred', $this->confirm())->assertSessionHasErrors(['referral' => 'rx']);
        $this->enter('clinician');
        $this->post($url.'cancelled', ['revision' => 2, 'note' => 'Withdraw request'])->assertSessionHasNoErrors();
        $this->enter('officer', true);
        $this->post($url.'transferred', $this->confirm())->assertSessionHasErrors(['referral' => 'stale']);
        $this->assertDatabaseHas('patients', ['id' => $this->patient, 'facility' => 'TRP-01']);
    }

    public function test_roles_are_restricted(): void
    {
        foreach (['manager', 'patient', 'lab', 'pharmacist', 'admin'] as $h) {
            $this->enter($h);
            $this->get('/referrals')->assertForbidden();
            $this->post('/referrals', $this->payload())->assertForbidden();
        }
    }
}

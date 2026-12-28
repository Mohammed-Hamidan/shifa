<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class PharmacyTest extends TestCase
{
    use RefreshDatabase;

    private string $patient;

    private string $drug;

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
        $this->patient = DB::table('patients')->where('reference', 'LY-1301')->value('id');
        $this->drug = DB::table('medicines')->where('sku', 'DEMO-A')->value('id');
        $this->enter('clinician');
    }

    private function prescribe(int $quantity = 10)
    {
        $this->post('/pharmacy/'.$this->patient.'/prescribe', ['medicine_id' => $this->drug, 'quantity' => $quantity, 'instructions' => 'synthetic text', 'valid_until' => today()->addDays(1)->toDateString()])->assertRedirect('/pharmacy/'.$this->patient);

        return '/pharmacy/'.DB::table('prescriptions')->sole()->id;
    }

    private function plan()
    {
        return $this->get('/pharmacy')->assertOk()->viewData('page')['props']['scripts'][0]->plan;
    }

    public function test_dispenses_once_across_lots_and_records_balances(): void
    {
        $url = $this->prescribe().'/dispense';
        $this->post($url)->assertForbidden();
        $this->enter('pharmacist');
        $this->get('/notifications')->assertSee('rx')->assertSee('low')->assertSee('soon')->assertDontSee('synthetic text');
        $plan = $this->plan();
        $this->assertSame([8, 2], array_column($plan, 'quantity'));
        $this->post($url, ['plan' => array_reverse($plan)])->assertSessionHasErrors('pharmacy');
        $this->post($url, compact('plan'))->assertRedirect('/pharmacy');
        $this->post($url, compact('plan'))->assertSessionHasErrors('pharmacy');
        $this->assertDatabaseHas('stock_lots', ['batch' => 'A-12', 'balance' => 0]);
        $this->assertDatabaseHas('stock_lots', ['batch' => 'A-100', 'balance' => 22]);
        $this->assertSame(-10, DB::table('stock_moves')->where('kind', 'dispense')->sum('delta'));
        $this->assertDatabaseHas('chart_events', ['action' => 'dispensed']);
        $this->get('/clinical/'.$this->patient)->assertForbidden();
    }

    public function test_stock_changes_shortage_and_expiry(): void
    {
        $url = $this->prescribe(26).'/dispense';
        $this->enter('pharmacist');
        $plan = $this->plan();
        $lot = DB::table('stock_lots')->where('batch', 'A-12')->sole();
        $this->post('/pharmacy/'.$lot->id.'/remove', ['quantity' => 1, 'balance' => 8, 'reason' => 'Damaged'])->assertSessionHasNoErrors();
        $this->post($url, compact('plan'))->assertSessionHasErrors('pharmacy');
        DB::table('stock_lots')->where('id', $lot->id)->update(['expiry' => today()->subDay()->toDateString()]);
        $this->assertEmpty($this->plan());
        $this->post($url, ['plan' => []])->assertSessionHasErrors('pharmacy');
        $this->assertDatabaseHas('stock_lots', ['batch' => 'A-100', 'balance' => 24]);
        $this->travel(2)->days();
        $this->post($url, compact('plan'))->assertSessionHasErrors('pharmacy');
        $this->assertDatabaseMissing('stock_moves', ['kind' => 'dispense']);
    }

    public function test_cancellation_and_scope(): void
    {
        $url = $this->prescribe();
        $this->post($url.'/cancel', ['reason' => 'Replaced'])->assertSessionHasNoErrors();
        $grant = DB::table('assignments')->where('user_id', auth()->id())->where('site', 'BEN-01')->value('id');
        $this->post('/workspaces', compact('grant'))->assertRedirect('/');
        $this->withHeader('X-Workspace', session('context'));
        $this->get('/pharmacy')->assertDontSee('DEMO-A')->assertDontSee('synthetic text');
        $this->get('/pharmacy/'.$this->patient)->assertNotFound();
        $this->post($url.'/cancel')->assertNotFound();
        $this->enter('pharmacist');
        $this->post($url.'/dispense')->assertSessionHasErrors('pharmacy');
        DB::table('medicines')->where('id', $this->drug)->update(['site' => 'BEN-01']);
        $this->post('/pharmacy/'.$this->drug.'/receive')->assertNotFound();
        $this->post($url.'/dispense')->assertNotFound();
        $this->enter('officer');
        $this->post('/pharmacy/'.$this->patient.'/prescribe')->assertForbidden();
        foreach (['patient', 'lab', 'manager'] as $h) {
            $this->enter($h);
            $this->get('/pharmacy')->assertForbidden();
        }
    }

    public function test_receipt_validation_and_idempotency(): void
    {
        $this->enter('pharmacist');
        $this->post('/pharmacy/products', ['sku' => 'Test', 'name' => 'Synthetic', 'unit' => 'box', 'minimum' => 2])->assertSessionHasNoErrors();
        $url = '/pharmacy/'.DB::table('medicines')->where('sku', 'TEST')->value('id').'/receive';
        $payload = ['batch' => 'demo9', 'quantity' => 8, 'expiry' => today()->toDateString()];
        $this->post($url, ['expiry' => '2020-01-01'] + $payload)->assertSessionHasErrors('expiry');
        $this->post($url, $payload)->assertSessionHasNoErrors();
        $this->post($url, $payload)->assertSessionHasErrors('pharmacy');
        $this->assertDatabaseHas('stock_lots', ['batch' => 'DEMO9', 'balance' => 8]);
    }
}

<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ClinicalTest extends TestCase
{
    use RefreshDatabase;

    private string $patient;

    private string $chart;

    private string $lab;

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
        $this->chart = '/clinical/'.$this->patient;
        $this->enter('clinician');
        $this->post($this->chart.'/orders', ['test' => 'Demo assay', 'sample' => 'Synthetic sample'])->assertSessionHasNoErrors();
        $this->lab = '/lab/'.DB::table('lab_orders')->sole()->id;
    }

    public function test_lab_lifecycle_with_corrections_and_notification(): void
    {
        $this->get($this->lab)->assertOk();
        $this->post($this->lab.'/collected', ['revision' => 1])->assertForbidden();
        $this->enter('lab');
        $this->get('/')->assertOk()->assertSee('Demo assay');
        $this->get('/notifications')->assertSee('specimen')->assertDontSee('Demo assay');
        $this->get($this->chart)->assertForbidden();
        $this->get('/patients')->assertForbidden();
        $this->post($this->lab.'/submitted', ['revision' => 1, 'result' => 'early'])->assertSessionHasErrors('revision');
        $this->post($this->lab.'/collected', ['revision' => 1])->assertRedirect($this->lab);
        $sample = DB::table('lab_orders')->sole()->specimen;
        $this->assertStringStartsWith('SP-', $sample);
        $this->post($this->lab.'/received', ['revision' => 2, 'specimen' => 'wrong'])->assertSessionHasErrors('specimen');
        $this->post($this->lab.'/received', ['revision' => 2, 'specimen' => $sample])->assertRedirect($this->lab);
        $this->post($this->lab.'/submitted', ['revision' => 3, 'result' => 'firstdraft'])->assertRedirect($this->lab);
        $this->post($this->lab.'/verified', ['revision' => 4])->assertForbidden();
        $this->enter('officer');
        foreach ([$this->chart, $this->lab, '/lab', '/notifications'] as $url) {
            $this->get($url)->assertOk()->assertDontSee('firstdraft');
        }
        $this->post($this->lab.'/verified', ['revision' => 4])->assertForbidden();
        $this->enter('clinician');
        $this->get('/notifications')->assertSee('labReview');
        $this->post($this->lab.'/returned', ['revision' => 4, 'reason' => 'check units'])->assertRedirect($this->lab);
        $this->enter('lab');
        $this->get($this->lab)->assertSee('check units');
        $this->get('/notifications')->assertSee('correction')->assertDontSee('check units');
        $this->post($this->lab.'/submitted', ['revision' => 5, 'result' => 'correctedvalue'])->assertRedirect($this->lab);
        $this->enter('clinician');
        $this->post($this->lab.'/verified', ['revision' => 4])->assertSessionHasErrors('revision');
        $this->post($this->lab.'/verified', ['revision' => 6])->assertRedirect($this->lab);
        $this->post($this->lab.'/returned', ['revision' => 7, 'reason' => 'late'])->assertSessionHasErrors('revision');
        $this->get('/notifications')->assertSee('labReady')->assertDontSee('correctedvalue');
        $this->get($this->chart)->assertSee('correctedvalue')->assertDontSee('firstdraft');
        $this->get($this->lab)->assertSee('firstdraft')->assertSee('correctedvalue');
        $this->assertDatabaseCount('lab_orders', 1);
    }

    public function test_facility_boundaries_and_clinical_notes(): void
    {
        $note = array_fill_keys(['history', 'findings', 'assessment', 'plan'], 'privatenote');
        $this->post($this->chart.'/consult', $note)->assertRedirect($this->chart);
        $this->get($this->chart)->assertOk()->assertSee('privatenote');
        $grant = DB::table('assignments')->where('user_id', auth()->id())->where('site', 'BEN-01')->value('id');
        $this->post('/workspaces', compact('grant'))->assertRedirect('/');
        $this->withHeader('X-Workspace', session('context'));
        $this->get($this->chart)->assertNotFound();
        $this->get($this->lab)->assertNotFound();
        $this->get('/lab')->assertDontSee('Demo assay');
        $this->post($this->chart.'/consult', $note)->assertNotFound();
        $this->enter('officer');
        $this->post($this->chart.'/consult', $note)->assertForbidden();
        $this->post($this->chart.'/orders', [])->assertForbidden();
        foreach (['manager', 'patient', 'admin'] as $h) {
            $this->enter($h);
            $this->get('/lab')->assertForbidden();
            $this->get($this->chart)->assertForbidden();
        }
    }

    public function test_archived_files_are_unavailable_and_audited(): void
    {
        $path = $this->chart.'/files';
        $this->post($path, ['title' => 'Test', 'file' => UploadedFile::fake()->createWithContent('bad.pdf', 'not a PDF')])->assertSessionHasErrors('file');
        $bytes = "%PDF-1.4\n%%EOF";
        $this->post($path, ['title' => 'Test', 'file' => UploadedFile::fake()->createWithContent('sample.pdf', $bytes)])->assertRedirect($this->chart);
        $url = $path.'/'.DB::table('chart_files')->sole()->id;
        $this->get($url)->assertOk()->assertContent($bytes);
        $this->enter('lab');
        $this->get($url)->assertForbidden();
        $this->enter('officer');
        $this->post($url)->assertForbidden();
        $this->enter('clinician');
        $this->post($url)->assertRedirect($this->chart);
        $this->get($url)->assertNotFound();
        foreach (['uploaded', 'downloaded', 'archived'] as $action) {
            $this->assertDatabaseHas('chart_events', compact('action'));
        }
    }
}

<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ReportsTest extends TestCase
{
    use RefreshDatabase;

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
        $this->enter('analyst');
    }

    private function spec(array $extra = [])
    {
        return $extra + ['title' => '=1+2', 'source' => 'example', 'month' => '2026-11', 'region' => '', 'site' => '', 'language' => 'ar', 'metrics' => ['active', 'coverage', 'due', 'received'], 'grouping' => 'site'];
    }

    private function draft(array $extra = [])
    {
        $this->post('/reports', $this->spec($extra))->assertSessionHasNoErrors();
        $id = DB::table('report_specs')->sole()->id;
        $this->post('/reports/'.$id.'/prepare')->assertSessionHasNoErrors();

        return DB::table('report_editions')->sole();
    }

    private function approve($row)
    {
        return $this->post('/reports/'.$row->id.'/decision', ['reason' => 'checked example', 'decision' => 'approved', 'digest' => $row->digest]);
    }

    public function test_roles_and_unapproved_files(): void
    {
        $this->get('/')->assertOk();
        $this->get('/patients')->assertForbidden();
        $this->post('/reports', $this->spec(['metrics' => ['patient_id']]))->assertSessionHasErrors('metrics.0');
        $d = $this->draft();
        $this->approve($d)->assertForbidden();
        $this->post('/reports/'.$d->id.'/files', ['format' => 'pdf'])->assertForbidden();
        $this->enter('national');
        $this->post('/reports', $this->spec())->assertForbidden();
        DB::table('report_editions')->where('id', $d->id)->update(['author' => auth()->id()]);
        $this->approve($d)->assertForbidden();
        foreach (['admin', 'manager', 'regional', 'patient', 'officer'] as $h) {
            $this->enter($h);
            $this->get('/reports')->assertForbidden();
        }
    }

    public function test_partial_month_and_stale_aggregates(): void
    {
        $d = $this->draft(['source' => 'local', 'month' => '2026-12']);
        $this->assertSame('blocked', $d->status);
        $this->enter('national');
        $this->approve($d)->assertSessionHasErrors('report');
    }

    public function test_changed_local_snapshot_cannot_be_approved(): void
    {
        $d = $this->draft(['source' => 'local', 'month' => '2026-11']);
        DB::table('facilities')->where('code', 'TRP-01')->update(['ar' => 'تعديل']);
        $this->enter('national');
        $this->approve($d)->assertRedirect('/reports');
        $this->assertDatabaseHas('report_editions', ['id' => $d->id, 'status' => 'stale']);
    }

    public function test_superseded_draft_and_immutable_revision(): void
    {
        $d = $this->draft();
        $url = '/reports/'.$d->spec_id.'/prepare';
        $this->post($url, ['note' => 'recalculation'])->assertSessionHasNoErrors();
        $this->enter('national');
        $this->approve($d)->assertSessionHasErrors('report');
        $revision = DB::table('report_editions')->where('revision', 2)->sole();
        $this->approve($revision)->assertSessionHasNoErrors();
        $this->approve($revision)->assertSessionHasErrors('report');
        $this->enter('analyst');
        $this->post($url, ['note' => 'updated'])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('report_editions', ['id' => $revision->id, 'status' => 'approved', 'snapshot' => $revision->snapshot]);
    }

    public function test_download_requires_current_grant_requester_checksum_and_expiry(): void
    {
        $d = $this->draft();
        $this->enter('national');
        $this->approve($d)->assertSessionHasNoErrors();
        $this->post('/reports/'.$d->id.'/files', ['format' => 'xlsx'])->assertSessionHasNoErrors();
        $file = DB::table('report_files')->sole();
        $url = '/report-files/'.$file->id;
        $bytes = $this->get($url)->assertOk()->getContent();
        $this->assertStringStartsWith('PK', $bytes);
        $this->assertSame($file->checksum, hash('sha256', $bytes));
        $this->enter('analyst');
        $this->get($url)->assertForbidden();
        $this->enter('national');
        $assignment = DB::table('assignments')->where('id', $file->grant_id);
        $assignment->update(['export_reports' => false]);
        $this->get($url)->assertForbidden();
        $assignment->update(['export_reports' => true]);
        DB::table('report_files')->where('id', $file->id)->update(['payload' => 'abcd']);
        $this->get($url)->assertStatus(410);
        DB::table('report_files')->where('id', $file->id)->update(['payload' => $file->payload]);
        $this->travel(16)->minutes();
        $this->get($url)->assertStatus(410);
        $this->assertDatabaseHas('access_events',['action' => 'download.denied', 'target' => $file->id]);
    }
}

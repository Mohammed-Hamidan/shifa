<?php

namespace App\Http\Controllers;

use App\Support\Access;
use App\Support\Inbox;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class InboxController extends Controller
{
    public function index(Request $r)
    {
        $g = $r->attributes->get('grant');
        $settings = $g->role === 'PT' ? Inbox::settings($g) : null;

        return Inertia::render('Notifications', ['notices' => Inbox::items($r), 'preferences' => $settings, 'muted' => $settings && Inbox::muted($settings)]);
    }

    public function save(Request $r)
    {
        $g = $r->attributes->get('grant');
        abort_unless($g->role === 'PT', 403);
        $data = $r->validate(['appointments' => 'required|boolean', 'daily' => 'required|boolean', 'quiet' => 'required|boolean', 'start' => 'required|date_format:H:i', 'end' => 'required|date_format:H:i|different:start']);
        DB::table('notice_settings')->updateOrInsert(['assignment_id' => $g->id], $data + ['updated_at' => now()]);
        Access::log('notice.settings', $g->id, json_encode($data));

        return redirect('/notifications');
    }

    public function read(Request $r)
    {
        $ids = $r->validate(['ids' => 'required|array|list|min:1', 'ids.*' => 'required|string|size:64|distinct'])['ids'];
        $valid = Inbox::items($r)->keyBy('id');
        $rows = [];
        foreach ($ids as $id) {
            abort_unless($valid->has($id), 404);
            $rows[] = ['assignment_id' => session('grant'), 'token' => $id, 'read_at' => now()];
        }
        foreach (array_chunk($rows, 200) as $batch) {
            DB::table('notice_reads')->insertOrIgnore($batch);
        }

        return redirect('/notifications');
    }
}

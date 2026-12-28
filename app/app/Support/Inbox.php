<?php

namespace App\Support;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class Inbox
{
    public static function settings(object $g): array
    {
        $s = DB::table('notice_settings')->where('assignment_id', $g->id)->first();

        return ['appointments' => (bool) ($s->appointments ?? false), 'daily' => (bool) ($s->daily ?? false), 'quiet' => (bool) ($s->quiet ?? false), 'start' => $s->start ?? '22:00', 'end' => $s->end ?? '08:00'];
    }

    public static function muted(array $s): bool
    {
        $time = now()->format('H:i');

        return $s['quiet'] && ($s['start'] < $s['end'] ? ($time >= $s['start'] && $time < $s['end']) : ($time >= $s['start'] || $time < $s['end']));
    }

    // Derive the active inbox from authorized records. Only opaque read receipts persist.
    public static function items(Request $r)
    {
        if ($r->attributes->has('inbox')) {
            return $r->attributes->get('inbox');
        }
        $g = $r->attributes->get('grant');
        if (! $g) {
            return collect();
        }
        $items = collect();
        $add = function ($kind, $source, $date, $url = '/') use ($items, $g) {
            $id = hash_hmac('sha256', implode('|', [auth()->id(), $g->id, $kind, $source]), config('app.key'));
            $items->put($id, compact('id', 'kind', 'date', 'url'));
        };
        $today = today()->toDateString();
        if ($g->role === 'PT') {
            $s = self::settings($g);
            $patient = DB::table('assignments as a')->join('patients as p', 'p.id', '=', 'a.patient_id')->where('a.id', $g->id)->where('a.user_id', auth()->id())->where('p.facility', $g->site)->value('p.id');
            if ($patient && ! self::muted($s)) {
                if ($s['appointments']) {
                    foreach (DB::table('visits')->where('patient_id', $patient)->where('status', 'scheduled')->whereBetween('visit_date', [$today, today()->addDay()->toDateString()])->orderBy('visit_date')->get() as $v) {
                        $add('visit', $v->id.$today, $v->visit_date);
                    }
                }
                if ($s['daily']) {
                    $id = DB::table('report_windows as w')->join('episodes as e', 'e.id', '=', 'w.episode_id')->leftJoin('check_ins as c', 'c.window_id', '=', 'w.id')->where('e.patient_id', $patient)->where('e.site', $g->site)->whereNull('e.closed_at')->whereNull('w.pause_reason')->whereNull('c.id')->where('w.day', $today)->value('w.id');
                    if ($id) {
                        $add('daily', $id, $today);
                    }
                }
            }
        } elseif ($g->role === 'PH') {
            foreach (Pharmacy::pending($g->site)->where('r.status', 'pending')->where('r.valid_until', '>=', $today)->get(['r.id', 'r.created_at']) as $rx) {
                $add('rx', $rx->id, substr($rx->created_at, 0, 10), '/pharmacy?tab=rx&filter=pending');
            }
            foreach (Pharmacy::catalog($g->site) as $item) {
                if ($item->low) {
                    $add('low', $item->id.$today, $today, '/pharmacy?tab=stock&filter=low');
                }
                foreach ($item->lots as $lot) {
                    if (in_array($lot->flag, ['expired', 'soon'])) {
                        $add($lot->flag, $lot->id, $lot->expiry, '/pharmacy?tab=lots&filter='.$lot->flag);
                    }
                }
            }
        } elseif ($g->role === 'LT') {
            $orders = DB::table('lab_orders as l')->join('patients as p', 'p.id', '=', 'l.patient_id')
                ->where('l.site', $g->site)->where('p.facility', $g->site)->whereIn('l.status', ['ordered', 'returned'])
                ->get(['l.id', 'l.revision', 'l.created_at', 'l.status']);
            foreach ($orders as $order) {
                $add($order->status === 'returned' ? 'correction' : 'specimen', $order->id.$order->revision, substr($order->created_at, 0, 10), '/lab/'.$order->id);
            }
        } elseif ($g->role === 'HO') {
            $due = DB::table('case_contacts as c')->join('episodes as e', 'e.id', '=', 'c.episode_id')->join('patients as p', 'p.id', '=', 'e.patient_id')
                ->where('p.facility', $g->site)->where('c.due', '<=', $today)->orderBy('c.due')->get(['c.id', 'c.revision', 'c.due']);
            foreach ($due as $contact) {
                $add('contactDue', $contact->id.$contact->revision.$today, $contact->due, '/contacts?focus='.$contact->id);
            }
            $refs = DB::table('referrals')->where(fn ($q) => $q->where('origin', $g->site)->orWhere('destination', $g->site))
                ->where(fn ($q) => $q->whereNotNull('active_patient')->orWhere('updated_at', '>=', now()->subDays(7)))
                ->get(['id', 'origin', 'status', 'revision', 'updated_at']);
            foreach ($refs as $ref) {
                $outbound = $ref->origin === $g->site;
                if (($outbound && in_array($ref->status, ['requested', 'cancelled'])) || (! $outbound && in_array($ref->status, ['rejected', 'answered', 'transferred']))) {
                    continue;
                }
                $add('referral', $ref->id.$ref->revision, substr($ref->updated_at, 0, 10), '/referrals?focus='.$ref->id);
            }
            $states = $g->clinical_sign ? ['submitted', 'verified'] : ['verified'];
            foreach (DB::table('lab_orders as l')->join('patients as p', 'p.id', '=', 'l.patient_id')->where('l.site', $g->site)->where('p.facility', $g->site)->whereIn('l.status', $states)->where(fn ($q) => $q->whereNull('verified_at')->orWhere('verified_at', '>=', now()->subDays(7)))->get(['l.id', 'l.status', 'l.revision', 'l.verified_at', 'l.created_at']) as $lab) {
                $add($lab->status === 'verified' ? 'labReady' : 'labReview', $lab->id.$lab->revision, substr($lab->verified_at ?? $lab->created_at, 0, 10), '/lab/'.$lab->id);
            }
            Treatment::sync($g->site);
            $tasks = DB::table('follow_ups as f')->join('report_windows as w', 'w.id', '=', 'f.window_id')->join('episodes as e', 'e.id', '=', 'w.episode_id')->leftJoin('check_ins as c', 'c.window_id', '=', 'w.id')->where('e.site', $g->site)->whereNull('e.closed_at')->whereNull('f.resolved_at')->orderByDesc('f.opened_at')->get(['w.id', 'w.day', 'e.id as episode', 'c.id as receipt', 'c.response', 'f.trigger_code']);
            foreach ($tasks as $t) {
                $add($t->response === 'needs_help' ? 'help' : ($t->receipt ? 'late' : $t->trigger_code), $t->id.$t->receipt, $t->day, '/care/'.$t->episode);
            }
        } elseif ($g->role === 'SA') {
            foreach (DB::table('assignments')->where('state', 'pending')->where('sponsor', '!=', auth()->id())->where('ends', '>', $today)->get() as $a) {
                $add('access', $a->id, substr($a->created_at ?? $today, 0, 10), '/directory');
            }
        } elseif (in_array($g->role, ['NM', 'DA'])) {
            $review = $g->role === 'NM';
            $rows = DB::table('report_editions')->when($review, fn ($q) => $q->where('status', 'pending')->where('author', '!=', auth()->id()), fn ($q) => $q->where('author', auth()->id())->whereIn('status', ['approved', 'rejected', 'stale'])->where('reviewed_at', '>=', now()->subDays(7)))->latest()->get();
            foreach ($rows as $row) {
                $add($review ? 'review' : 'decision', $row->id, substr($row->reviewed_at ?? $row->created_at, 0, 10), '/reports');
            }
        }
        $seen = DB::table('notice_reads')->where('assignment_id', $g->id)->pluck('token')->flip();
        $result = $items->map(fn ($i) => $i + ['read' => $seen->has($i['id'])])->sortBy('read')->values();
        $r->attributes->set('inbox', $result);

        return $result;
    }
}

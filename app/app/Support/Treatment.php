<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class Treatment
{
    public static function ensure(bool $ok, string $message): void
    {
        if (! $ok) {
            throw ValidationException::withMessages(['care' => $message]);
        }
    }

    public static function open(object $patient, int $officer, ?string $at = null): string
    {
        self::ensure(! DB::table('episodes')->where('patient_id', $patient->id)->whereNull('closed_at')->exists(), 'active');
        $id = (string) Str::uuid();
        DB::table('episodes')->insert(['id' => $id, 'reference' => 'TB-'.strtoupper(Str::random(8)), 'patient_id' => $patient->id,
            'officer' => $officer, 'site' => $patient->facility, 'opened_at' => $at ?? now()]);

        return $id;
    }

    // The date range is half-open in Africa/Tripoli. Grace is a demo setting only.
    public static function sign(object $case, array $data, int $author, ?string $at = null): void
    {
        $from = CarbonImmutable::parse($data['starts']);
        $until = CarbonImmutable::parse($data['until']);
        self::ensure($from->lt($until) && $from->addDays(90)->gte($until), 'duration');
        self::ensure($data['starts'] >= substr($case->opened_at, 0, 10), 'before');
        $plans = DB::table('care_plans')->where('episode_id', $case->id);
        self::ensure($data['starts'] >= ($plans->max('until') ?? ''), 'overlap');
        $pause = $data['pause'] ?? null;
        if ($pause) {
            self::ensure($pause >= $data['starts'] && $pause < $data['until'] && filled($data['pause_reason'] ?? null), 'pause');
        }
        $id = (string) Str::uuid();
        DB::table('care_plans')->insert(['id' => $id, 'episode_id' => $case->id, 'revision' => $plans->count() + 1,
            'author' => $author, 'signed_at' => $at ?? now(), 'source' => $data['source'], 'source_date' => $data['source_date'],
            'instructions' => $data['instructions'], 'starts' => $data['starts'], 'until' => $data['until']]);
        $windows = [];
        for ($date = $from; $date->lt($until); $date = $date->addDay()) {
            $day = $date->toDateString();
            $windows[] = ['id' => (string) Str::uuid(), 'episode_id' => $case->id, 'plan_id' => $id, 'day' => $day,
                'due_at' => $date->addDay()->addHours(2), 'pause_reason' => $day === $pause ? $data['pause_reason'] : null];
        }
        DB::table('report_windows')->insert($windows);
    }

    public static function sync(?string $site = null): int
    {
        $due = DB::table('report_windows as w')->join('episodes as e', 'e.id', '=', 'w.episode_id')
            ->leftJoin('check_ins as c', 'c.window_id', '=', 'w.id')->leftJoin('follow_ups as f', 'f.window_id', '=', 'w.id')
            ->whereNull('e.closed_at')->whereNull('w.pause_reason')->whereNull('f.window_id')
            ->whereNull('c.id')->where('w.due_at', '<=', now())
            ->when($site, fn ($q) => $q->where('e.site', $site))->pluck('w.id');
        $added = 0;
        foreach ($due as $id) {
            $added += DB::table('follow_ups')->insertOrIgnore(['window_id' => $id, 'trigger_code' => 'gap', 'opened_at' => now()]);
        }

        return $added;
    }

    public static function windows(string $id)
    {
        return DB::table('report_windows as w')->leftJoin('check_ins as c', 'w.id', '=', 'c.window_id')
            ->leftJoin('follow_ups as f', 'w.id', '=', 'f.window_id')->where('w.episode_id', $id)
            ->orderByDesc('w.day')->get(['w.id', 'w.day', 'w.due_at', 'w.plan_id', 'w.pause_reason', 'c.response', 'c.received_at',
                'c.id as receipt', 'f.trigger_code', 'f.resolved_at'])->map(function ($w) {
                    $w->status = match (true) {
                        $w->pause_reason !== null => 'paused',
                        $w->response !== null => 'received',
                        $w->day > today()->toDateString() => 'upcoming',
                        $w->due_at <= now()->toDateTimeString() => 'no_report',
                        default => 'awaiting'
                    };

                    return $w;
                });
    }
}

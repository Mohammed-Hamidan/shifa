<?php

namespace Database\Seeders;

use App\Models\User;
use App\Support\Treatment;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class TreatmentSeeder extends Seeder
{
    public function run(): void
    {
        abort_unless(\App\Support\Preview::canSeed(), 403);
        DB::transaction(function () {
            $patient = DB::table('patients')->where('reference', 'LY-1301')->first();
            if ($patient && $patient->facility !== 'TRP-01') {
                return;
            }
            if (! $patient) {
                throw new \RuntimeException('Run DatabaseSeeder first.');
            }
            foreach (['clinician' => 'HO', 'patient' => 'PT'] as $handle => $role) {
                $user = User::firstOrNew(['email' => $handle.'@shifa.invalid']);
                if (! $user->exists) {
                    $user->forceFill(['name' => 'Demo '.$handle, 'handle' => $handle, 'password' => Str::random(48)])->save();
                }
                $users[$handle] = $user->id;
                foreach ($role === 'PT' ? ['TRP-01'] : ['TRP-01', 'BEN-01'] as $site) {
                    $key = ['user_id' => $user->id, 'site' => $site, 'role' => $role, 'sponsor' => null];
                    if (! DB::table('assignments')->where($key)->exists()) {
                        DB::table('assignments')->insert($key + ['id' => (string) Str::uuid(), 'handle' => $handle, 'clinical_sign' => $role === 'HO',
                            'patient_id' => $role === 'PT' ? $patient->id : null, 'state' => 'active', 'starts' => '2025-01-01', 'ends' => '2031-01-01', 'created_at' => now(), 'updated_at' => now()]);
                    }
                }
            }
            if (DB::table('episodes')->where('patient_id', $patient->id)->exists()) {
                return;
            }
            $start = today()->subDays(4);
            $id = Treatment::open($patient, $users['clinician'], $start->toDateTimeString());
            $case = DB::table('episodes')->find($id);
            Treatment::sign($case, ['starts' => $start->toDateString(), 'until' => today()->addDays(7)->toDateString(), 'source' => 'SIM-01',
                'source_date' => $start->toDateString(), 'instructions' => 'Daily demo check-in · تسجيل بلاغ تجريبي يومي',
                'pause' => today()->subDays(3)->toDateString(), 'pause_reason' => 'demo_pause'], $users['clinician'], $start->toDateTimeString());
            $w = DB::table('report_windows')->where('episode_id', $id)->where('day', $start->toDateString())->first();
            DB::table('check_ins')->insert(['id' => (string) Str::uuid(), 'window_id' => $w->id, 'reporter' => $users['patient'],
                'response' => 'reported', 'received_at' => $start->copy()->addHours(9)]);
            Treatment::sync('TRP-01');
        });
    }
}

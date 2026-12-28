<?php

namespace Database\Seeders;

use App\Models\Patient;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AccessSeeder extends Seeder
{
    public function run(): void
    {
        abort_unless(\App\Support\Preview::canSeed(), 403);
        foreach ([['TRP-01', 'Tripoli clinic', 'عيادة طرابلس', 'West'], ['BEN-01', 'Benghazi clinic', 'عيادة بنغازي', 'East']] as [$code,$en,$ar,$region]) {
            DB::table('facilities')->insertOrIgnore(compact('code', 'en', 'ar', 'region') + [
                'opens' => '2025-01-01', 'state' => 'active', 'service' => 'clinic', 'created_at' => now(), 'updated_at' => now()]);
        }
        foreach ([['officer', 'HO'], ['manager', 'FM'], ['admin', 'SA'], ['reviewer', 'SA'], ['regional', 'RC'], ['national', 'NM']] as [$handle,$role]) {
            $user = User::firstOrNew(['email' => ($handle === 'officer' ? 'demo' : $handle).'@shifa.invalid']);
            if (! $user->exists) {
                $user->forceFill(['name' => 'Demo '.$handle, 'password' => Str::random(48)]);
            }
            $user->handle = $handle;
            $user->save();
            foreach (in_array($role, ['HO', 'FM']) ? ['TRP-01', 'BEN-01'] : [null] as $site) {
                $keys = ['user_id' => $user->id, 'role' => $role, 'site' => $site, 'sponsor' => null];
                if (! DB::table('assignments')->where($keys)->exists()) {
                    DB::table('assignments')->insert($keys + ['id' => Str::uuid()->toString(), 'handle' => $handle, 'state' => 'active',
                        'region' => $role === 'RC' ? 'West' : null, 'starts' => '2025-01-01', 'ends' => '2031-01-01', 'created_at' => now(), 'updated_at' => now()]);
                }
            }
        }
        foreach (range(1, 6) as $i) {
            if (Patient::where('reference', 'BE-200'.$i)->exists()) {
                continue;
            }
            $p = Patient::firstOrNew(['facility' => 'BEN-01', 'reference' => 'BE-200'.$i]);
            if (! $p->exists) {
                $p->fill(['alias' => 'East 0'.$i, 'birth_year' => 1980 + $i, 'sex' => $i % 2 ? 'F' : 'M'])->save();
                $p->visits()->create(['visit_date' => today()->addDays($i - 1)->toDateString()]);
            }
        }
    }
}

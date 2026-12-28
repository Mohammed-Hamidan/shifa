<?php

namespace Database\Seeders;

use App\Models\User;
use App\Support\Pharmacy;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PharmacySeeder extends Seeder
{
    public function run(): void
    {
        abort_unless(\App\Support\Preview::canSeed(), 403);
        DB::transaction(function () {
            $user = User::firstOrNew(['email' => 'pharmacist@shifa.invalid']);
            if (! $user->exists) {
                $user->forceFill(['name' => 'Demo pharmacist', 'handle' => 'pharmacist', 'password' => Str::random(48)])->save();
            }
            $key = ['user_id' => $user->id, 'site' => 'TRP-01', 'role' => 'PH', 'sponsor' => null];
            if (! DB::table('assignments')->where($key)->exists()) {
                DB::table('assignments')->insert($key + ['id' => (string) Str::uuid(), 'handle' => 'pharmacist', 'state' => 'active', 'starts' => '2025-01-01', 'ends' => '2031-01-01', 'created_at' => now(), 'updated_at' => now()]);
            }
            foreach (['A' => [12 => 8, 100 => 24], 'B' => [70 => 4], 'C' => [90 => 36]] as $suffix => $lots) {
                $sku = 'DEMO-'.$suffix;
                if (DB::table('medicines')->where('site', 'TRP-01')->where('sku', $sku)->exists()) {
                    continue;
                }
                $id = (string) Str::uuid();
                DB::table('medicines')->insert(compact('id', 'sku') + ['site' => 'TRP-01', 'name' => 'Synthetic '.$suffix, 'unit' => 'unit', 'minimum' => 5, 'creator' => $user->id, 'created_at' => now()]);
                foreach ($lots as $days => $quantity) {
                    Pharmacy::receive($id, ['batch' => $suffix.'-'.$days, 'expiry' => today()->addDays($days)->toDateString(), 'quantity' => $quantity], $user->id);
                }
            }
        });
    }
}

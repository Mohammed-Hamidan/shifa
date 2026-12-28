<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class LaboratorySeeder extends Seeder
{
    public function run(): void
    {
        abort_unless(\App\Support\Preview::canSeed(), 403);
        DB::transaction(function () {
            $user = User::firstOrNew(['email' => 'lab@shifa.invalid']);
            if (! $user->exists) {
                $user->forceFill(['name' => 'Demo technician', 'handle' => 'lab', 'password' => Str::random(48)])->save();
            }
            $key = ['user_id' => $user->id, 'site' => 'TRP-01', 'role' => 'LT', 'sponsor' => null];
            if (! DB::table('assignments')->where($key)->exists()) {
                DB::table('assignments')->insert($key + ['id' => (string) Str::uuid(), 'handle' => 'lab', 'state' => 'active', 'starts' => '2025-01-01', 'ends' => '2031-01-01', 'created_at' => now(), 'updated_at' => now()]);
            }
        });
    }
}

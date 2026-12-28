<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ReportingSeeder extends Seeder
{
    public function run(): void
    {
        abort_unless(\App\Support\Preview::canSeed(), 403);
        $user = User::firstOrNew(['email' => 'analyst@shifa.invalid']);
        if (! $user->exists) {
            $user->forceFill(['name' => 'Demo analyst', 'handle' => 'analyst', 'password' => Str::random(48)])->save();
        }
        $roles = DB::table('assignments');
        if (! $roles->where('user_id', $user->id)->where('role', 'DA')->exists()) {
            DB::table('assignments')->insert(['id' => (string) Str::uuid(), 'user_id' => $user->id, 'role' => 'DA', 'handle' => 'analyst', 'state' => 'active', 'starts' => '2025-01-01', 'ends' => '2031-01-01', 'export_reports' => true, 'created_at' => now(), 'updated_at' => now()]);
            DB::table('assignments')->where('role', 'NM')->where('handle', 'national')->update(['export_reports' => true]);
        }
    }
}

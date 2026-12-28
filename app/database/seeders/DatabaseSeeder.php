<?php

namespace Database\Seeders;

use App\Models\Patient;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        if (! \App\Support\Preview::canSeed()) {
            throw new \RuntimeException('Synthetic fixtures only.');
        }
        $user = User::firstOrNew(['email' => 'demo@shifa.invalid']);
        if (! $user->exists) {
            $user->forceFill(['name' => 'Demo officer', 'password' => Str::random(48), 'facility' => 'TRP-01'])->save();
        }
        foreach (range(1, 36) as $i) {
            $id = sprintf('LY-%04d', 1300 + $i);
            if (Patient::where('reference', $id)->exists()) {
                continue;
            }
            $patient = Patient::firstOrNew(['facility' => 'TRP-01', 'reference' => $id]);
            if ($patient->exists) {
                continue;
            }
            $patient->fill(['alias' => 'Demo '.sprintf('%02d', $i), 'birth_year' => 1965 + ($i * 13) % 46, 'sex' => $i % 2 ? 'F' : 'M'])->save();
            $offset = ($i * 5) % 14 - 6;
            $patient->visits()->create(['visit_date' => today()->addDays($offset)->toDateString(),
                'status' => $offset < 0 ? ($i % 4 ? 'completed' : 'cancelled') : 'scheduled']);
        }
        $this->call(AccessSeeder::class);
        $this->call(TreatmentSeeder::class);
        $this->call(ReportingSeeder::class);
        $this->call(LaboratorySeeder::class);
        $this->call(PharmacySeeder::class);
    }
}

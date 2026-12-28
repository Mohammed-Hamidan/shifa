<?php

namespace App\Support;

use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use RuntimeException;

final class Preview
{
    private static bool $initializing = false;

    public static function canSeed(): bool
    {
        return app()->environment('local', 'testing') || self::$initializing;
    }

    public static function initialize(): void
    {
        if (! app()->runningInConsole() || ! app()->environment('staging') || ! config('shifa.preview') || config('app.debug') || ! config('session.encrypt') || ! config('app.key') || User::exists() || DB::table('patients')->exists() || DB::table('facilities')->exists()) {
            throw new RuntimeException('Requires a new empty SHIFA staging installation with debugging disabled.');
        }
        $file = storage_path('initial-access.txt');
        $old = umask(0077);
        $handle = fopen($file, 'xb');
        umask($old);
        if (! $handle) {
            throw new RuntimeException('Could not create a new credentials file.');
        }
        try {
            DB::transaction(function () use ($handle) {
                self::$initializing = true;
                try {
                    if (Artisan::call('db:seed', ['--class' => DatabaseSeeder::class, '--force' => true]) !== 0) {
                        throw new RuntimeException('Fixture initialization failed.');
                    }
                } finally {
                    self::$initializing = false;
                }
                $data = "SHIFA private preview\n".config('app.url')."/login\nSynthetic data only\n\n";
                foreach (User::orderBy('handle')->get() as $user) {
                    $password = bin2hex(random_bytes(16));
                    $user->forceFill(['password' => $password])->save();
                    $data .= $user->handle."\t".$password."\n";
                }
                if (fwrite($handle, $data) !== strlen($data) || ! fflush($handle)) {
                    throw new RuntimeException('Could not store initial credentials.');
                }
            });
        } finally {
            fclose($handle);
        }
    }
}

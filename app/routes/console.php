<?php

use App\Support\Preview;
use App\Support\Treatment;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('care:follow-ups', function () {
    $this->info('Follow-ups added: '.Treatment::sync());
});
Schedule::command('care:follow-ups')->hourly()->withoutOverlapping();

Artisan::command('shifa:initialize-preview', function () {
    Preview::initialize();
    $this->info('Private training accounts created. Retrieve storage/initial-access.txt locally and remove it after storing the passwords.');
})->purpose('Initialize an empty private staging database with synthetic records');

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

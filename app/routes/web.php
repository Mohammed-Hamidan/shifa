<?php

use App\Http\Controllers\AnalyticsController;
use App\Http\Controllers\ClinicalController;
use App\Http\Controllers\ContactController;
use App\Http\Controllers\DirectoryController;
use App\Http\Controllers\InboxController;
use App\Http\Controllers\PharmacyController;
use App\Http\Controllers\ReferralController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\TreatmentController;
use App\Http\Controllers\WorkspaceController;
use App\Http\Middleware\AccessContext;
use App\Http\Middleware\LocalWorkspace;
use App\Support\Access;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::middleware(LocalWorkspace::class)->group(function () {
    Route::get('/login', fn () => auth()->check() ? redirect('/') : Inertia::render('Login'))->name('login');
    Route::middleware(['guest', 'throttle:12,1'])->group(function () {
        Route::post('/demo', [DirectoryController::class, 'demo']);
        Route::post('/login', [DirectoryController::class, 'login']);
        Route::post('/activate', [DirectoryController::class, 'activate']);
    });
    Route::middleware('auth')->group(function () {
        Route::post('/logout', fn () => Access::end());
        Route::middleware(AccessContext::class)->group(function () {
            Route::get('/contacts', [ContactController::class, 'index']);
            Route::post('/contacts', [ContactController::class, 'store']);
            Route::post('/contacts/{id}/{action}', [ContactController::class, 'change'])->whereUuid('id')->whereIn('action', ['attempt', 'scheduled', 'declined', 'screened', 'review', 'reschedule', 'completed']);
            Route::get('/referrals', [ReferralController::class, 'index']);
            Route::post('/referrals', [ReferralController::class, 'store']);
            Route::post('/referrals/{id}/{action}', [ReferralController::class, 'change'])->whereUuid('id')->whereIn('action', ['accepted', 'rejected', 'cancelled', 'transferred', 'answered']);
            Route::get('/pharmacy/{patient?}', [PharmacyController::class, 'index'])->whereUuid('patient');
            Route::post('/pharmacy/products', [PharmacyController::class, 'create']);
            Route::post('/pharmacy/{id}/receive', [PharmacyController::class, 'receive'])->whereUuid('id');
            Route::post('/pharmacy/{id}/remove', [PharmacyController::class, 'remove'])->whereUuid('id');
            Route::post('/pharmacy/{patient}/prescribe', [PharmacyController::class, 'prescribe'])->whereUuid('patient');
            Route::post('/pharmacy/{id}/{action}', [PharmacyController::class, 'close'])->whereUuid('id')->whereIn('action', ['dispense', 'cancel']);
            Route::get('/clinical/{patient}', [ClinicalController::class, 'chart'])->whereUuid('patient');
            Route::post('/clinical/{patient}/consult', [ClinicalController::class, 'consult'])->whereUuid('patient');
            Route::post('/clinical/{patient}/orders', [ClinicalController::class, 'order'])->whereUuid('patient');
            Route::post('/clinical/{patient}/files', [ClinicalController::class, 'upload'])->whereUuid('patient');
            Route::match(['get', 'post'], '/clinical/{patient}/files/{file}', [ClinicalController::class, 'file'])->whereUuid(['patient', 'file']);
            Route::get('/lab/{order?}', [ClinicalController::class, 'index'])->whereUuid('order');
            Route::post('/lab/{order}/{step}', [ClinicalController::class, 'advance'])->whereUuid('order');
            Route::get('/notifications', [InboxController::class, 'index']);
            Route::post('/notifications/settings', [InboxController::class, 'save']);
            Route::post('/notifications/read', [InboxController::class, 'read']);
            Route::get('/workspaces', fn () => Inertia::render('Workspaces'));
            Route::post('/workspaces', [DirectoryController::class, 'switch']);
            Route::get('/', [DirectoryController::class, 'home'])->name('dashboard');
            Route::get('/analytics', AnalyticsController::class);
            Route::get('/reports', [ReportController::class, 'index']);
            Route::post('/reports', [ReportController::class, 'save']);
            Route::post('/reports/{id}/prepare', [ReportController::class, 'prepare'])->whereUuid('id');
            Route::post('/reports/{id}/decision', [ReportController::class, 'decide'])->whereUuid('id');
            Route::post('/reports/{id}/files', [ReportController::class, 'generate'])->whereUuid('id')->middleware('throttle:15,1');
            Route::get('/report-files/{id}', [ReportController::class, 'download'])->whereUuid('id');
            Route::get('/directory', [DirectoryController::class, 'home']);
            Route::post('/directory/{action}', [DirectoryController::class, 'change']);
            Route::get('/patients', [WorkspaceController::class, 'patients']);
            Route::get('/care', [TreatmentController::class, 'index']);
            Route::get('/care/{id}', [TreatmentController::class, 'show'])->whereUuid('id');
            Route::post('/patients/{id}/cases', [TreatmentController::class, 'open'])->whereUuid('id');
            Route::post('/care/{id}/{action}', [TreatmentController::class, 'change'])->whereUuid('id');
            Route::post('/check-ins', [TreatmentController::class, 'report']);
            Route::post('/patients', [WorkspaceController::class, 'store']);
            Route::get('/patients/{id}', [WorkspaceController::class, 'show'])->whereUuid('id');
            Route::put('/patients/{id}', [WorkspaceController::class, 'update'])->whereUuid('id');
            Route::get('/appointments', [WorkspaceController::class, 'appointments']);
            Route::post('/patients/{id}/visits', [WorkspaceController::class, 'schedule'])->whereUuid('id');
            Route::patch('/visits/{id}', [WorkspaceController::class, 'transition'])->whereUuid('id');
        });
    });
});

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('assignments', function (Blueprint $t) {
            $t->boolean('clinical_sign')->default(false);
            $t->foreignUuid('patient_id')->nullable()->constrained('patients');
        });
        Schema::create('episodes', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('patient_id')->constrained();
            $t->string('site');
            $t->foreign('site')->references('code')->on('facilities');
            $t->foreignId('officer')->constrained('users');
            $t->string('reference')->unique();
            $t->timestamp('opened_at');
            $t->timestamp('closed_at')->nullable();
            $t->string('active_programme')->nullable()->default('TB');
            $t->unique(['patient_id', 'active_programme']);
            $t->integer('version')->default(1);
            $t->text('closure_reason')->nullable();
        });
        Schema::create('care_plans', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('episode_id')->constrained();
            $t->integer('revision');
            $t->unique(['episode_id', 'revision']);
            $t->foreignId('author')->constrained('users');
            $t->timestamp('signed_at');
            $t->string('source');
            $t->date('source_date');
            $t->text('instructions');
            $t->date('starts');
            $t->date('until');
        });
        Schema::create('report_windows', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('episode_id')->constrained();
            $t->foreignUuid('plan_id')->constrained('care_plans');
            $t->date('day');
            $t->unique(['episode_id', 'day']);
            $t->timestamp('due_at')->index();
            $t->string('pause_reason')->nullable();
        });
        Schema::create('check_ins', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('window_id')->unique()->constrained('report_windows');
            $t->foreignId('reporter')->constrained('users');
            $t->string('response');
            $t->timestamp('received_at');
        });
        Schema::create('follow_ups', function (Blueprint $t) {
            $t->foreignUuid('window_id')->primary()->constrained('report_windows');
            $t->string('trigger_code');
            $t->timestamp('opened_at');
            $t->timestamp('resolved_at')->nullable();
        });
        Schema::create('care_reviews', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('episode_id')->constrained();
            $t->foreignUuid('window_id')->nullable()->constrained('report_windows');
            $t->foreignUuid('receipt_id')->nullable()->constrained('check_ins');
            $t->foreignId('author')->constrained('users');
            $t->string('kind');
            $t->integer('case_version');
            $t->text('basis');
            $t->text('decision');
            $t->timestamp('signed_at');
        });
    }

    public function down(): void
    {
        foreach (['care_reviews', 'follow_ups', 'check_ins', 'report_windows', 'care_plans', 'episodes'] as $table) {
            Schema::dropIfExists($table);
        }
        Schema::table('assignments', function (Blueprint $t) {
            $t->dropConstrainedForeignId('patient_id');
            $t->dropColumn('clinical_sign');
        });
    }
};

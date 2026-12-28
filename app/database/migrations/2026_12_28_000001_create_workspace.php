<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::rename('sessions', 'web_sessions');
        Schema::table('users', function (Blueprint $t) {
            $t->string('facility')->nullable();
        });
        Schema::create('patients', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->string('facility');
            $t->string('reference');
            $t->string('alias');
            $t->smallInteger('birth_year');
            $t->string('sex');
            $t->unsignedInteger('version')->default(1);
            $t->timestamps();
            $t->unique(['facility', 'reference']);
        });
        Schema::create('visits', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('patient_id')->constrained();
            $t->date('visit_date');
            $t->string('status')->default('scheduled');
            $t->timestamps();
            $t->unique(['patient_id', 'visit_date']);
        });
        Schema::create('workspace_events', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained();
            $t->string('action');
            $t->uuid('record_id');
            $t->timestamp('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('workspace_events');
        Schema::dropIfExists('visits');
        Schema::dropIfExists('patients');
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn('facility'));
        Schema::rename('web_sessions', 'sessions');
    }
};

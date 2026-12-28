<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $t) {
            $t->string('handle')->nullable()->unique();
            $t->boolean('enabled')->default(true);
        });
        Schema::create('facilities', function (Blueprint $t) {
            $t->string('code')->primary();
            $t->string('en');
            $t->string('ar');
            $t->string('region');
            $t->string('service');
            $t->date('opens');
            $t->string('state')->default('draft');
            $t->foreignId('proposer')->nullable()->constrained('users');
            $t->foreignId('reviewer')->nullable()->constrained('users');
            $t->timestamps();
        });
        Schema::create('assignments', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignId('user_id')->nullable()->constrained();
            $t->string('handle');
            $t->string('role');
            $t->string('site')->nullable();
            $t->foreign('site')->references('code')->on('facilities');
            $t->string('region')->nullable();
            $t->date('starts');
            $t->date('ends');
            $t->string('state')->default('pending');
            $t->foreignId('sponsor')->nullable()->constrained('users');
            $t->foreignId('reviewer')->nullable()->constrained('users');
            $t->string('invitation')->nullable()->unique();
            $t->timestamp('expires')->nullable();
            $t->timestamps();
            $t->index(['user_id', 'state']);
        });
        Schema::create('staff_sessions', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignId('user_id')->constrained();
            $t->timestamp('started');
            $t->timestamp('seen');
            $t->timestamp('revoked')->nullable();
        });
        Schema::create('access_events', function (Blueprint $t) {
            $t->id();
            $t->foreignId('actor')->constrained('users');
            $t->string('action');
            $t->string('target');
            $t->string('reason')->nullable();
            $t->timestamp('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('access_events');
        Schema::dropIfExists('staff_sessions');
        Schema::dropIfExists('assignments');
        Schema::dropIfExists('facilities');
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn(['enabled', 'handle']));
    }
};

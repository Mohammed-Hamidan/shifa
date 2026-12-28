<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('assignments', fn (Blueprint $t) => $t->boolean('export_reports')->default(false));
        Schema::create('report_specs', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignId('owner')->constrained('users');
            $t->json('definition');
            $t->timestamp('created_at');
        });
        Schema::create('report_editions', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('spec_id')->constrained('report_specs');
            $t->unsignedInteger('revision');
            $t->unique(['spec_id', 'revision']);
            $t->foreignId('author')->constrained('users');
            $t->foreignId('reviewer')->nullable()->constrained('users');
            $t->string('status');
            $t->string('note')->nullable();
            $t->string('decision')->nullable();
            $t->timestamp('created_at');
            $t->timestamp('reviewed_at')->nullable();
            $t->json('snapshot');
            $t->string('digest');
        });
        Schema::create('report_files', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->foreignUuid('edition_id')->constrained('report_editions');
            $t->foreignId('requester')->constrained('users');
            $t->foreignUuid('grant_id')->constrained('assignments');
            $t->string('format');
            $t->string('checksum');
            $t->timestamp('expires_at')->index();
            $t->longText('payload')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('report_files');
        Schema::dropIfExists('report_editions');
        Schema::dropIfExists('report_specs');
        Schema::table('assignments', fn (Blueprint $t) => $t->dropColumn('export_reports'));
    }
};

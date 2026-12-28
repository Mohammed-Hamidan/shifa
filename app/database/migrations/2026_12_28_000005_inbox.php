<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notice_settings', function (Blueprint $t) {
            $t->foreignUuid('assignment_id')->primary()->constrained()->cascadeOnDelete();
            $t->boolean('appointments');
            $t->boolean('daily');
            $t->boolean('quiet');
            $t->string('start', 5);
            $t->string('end', 5);
            $t->timestamp('updated_at');
        });
        Schema::create('notice_reads', function (Blueprint $t) {
            $t->foreignUuid('assignment_id')->constrained()->cascadeOnDelete();
            $t->string('token', 64);
            $t->timestamp('read_at');
            $t->primary(['assignment_id', 'token']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notice_reads');
        Schema::dropIfExists('notice_settings');
    }
};

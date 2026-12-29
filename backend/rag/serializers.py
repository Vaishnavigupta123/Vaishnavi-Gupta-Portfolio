from rest_framework import serializers

from .models import Chunk, Document, PipelineStage


class PipelineStageSerializer(serializers.ModelSerializer):
    class Meta:
        model = PipelineStage
        fields = ["name", "status", "started_at", "finished_at", "duration_ms", "details"]


class DocumentSerializer(serializers.ModelSerializer):
    stages = PipelineStageSerializer(many=True, read_only=True)
    chunk_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Document
        fields = [
            "id", "filename", "file_type", "size_bytes", "page_count", "char_count",
            "status", "error_message", "created_at", "stages", "chunk_count",
        ]


class ChunkSerializer(serializers.ModelSerializer):
    class Meta:
        model = Chunk
        fields = ["id", "index", "content", "char_count", "token_count"]

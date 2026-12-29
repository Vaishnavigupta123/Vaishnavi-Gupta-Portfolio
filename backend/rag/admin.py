from django.contrib import admin

from .models import Chunk, Conversation, Document, Message, PipelineStage

admin.site.register([Document, Chunk, PipelineStage, Conversation, Message])

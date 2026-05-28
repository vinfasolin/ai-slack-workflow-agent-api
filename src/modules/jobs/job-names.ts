export enum QueueName {
  SlackEvents = "slack-events",
  SlackCommands = "slack-commands",
  AiWorkflows = "ai-workflows",
  SlackResponses = "slack-responses"
}

export enum JobName {
  ProcessSlackEvent = "process-slack-event",
  ProcessSlackCommand = "process-slack-command",

  ProcessAiBrief = "process-ai-brief",
  ProcessAiSummary = "process-ai-summary",
  ProcessAiTasks = "process-ai-tasks",

  // Image generation: text -> image
  ProcessAiImage = "process-ai-image",

  // Image understanding: image -> text analysis
  ProcessAiImageAnalysis = "process-ai-image-analysis",

  // Audio transcription: audio -> text
  ProcessAiAudioTranscription = "process-ai-audio-transcription",

  // Speech generation: text -> audio
  ProcessAiSpeech = "process-ai-speech"
}
package ca.massai.assist;

import android.os.Bundle;
import android.service.voice.VoiceInteractionSession;
import android.service.voice.VoiceInteractionSessionService;

/** Creates a session whenever the assistant gesture is used with Massai selected. */
public class MassaiSessionService extends VoiceInteractionSessionService {
  @Override public VoiceInteractionSession onNewSession(Bundle args) {
    return new MassaiSession(this);
  }
}

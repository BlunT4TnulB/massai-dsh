package ca.massai.assist;

import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.service.voice.VoiceInteractionSession;

/**
 * What happens when the assistant gesture fires while Massai is the digital assistant.
 *
 * The session's only job is to bring the real surface forward: the WebView activity, which
 * starts listening immediately. The session then hides itself so there is no extra chrome
 * between the person and the mind.
 */
public class MassaiSession extends VoiceInteractionSession {
  MassaiSession(Context context) {
    super(context);
  }

  @Override public void onShow(Bundle args, int showFlags) {
    super.onShow(args, showFlags);
    try {
      Intent open = new Intent(getContext(), MainActivity.class);
      open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
      getContext().startActivity(open);
    } catch (Exception ignored) {
      // If the activity cannot start, the session stays visible rather than crashing.
      return;
    }
    hide();
  }
}

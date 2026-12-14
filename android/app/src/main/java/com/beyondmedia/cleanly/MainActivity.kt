package com.beyondmedia.cleanly

import android.os.Bundle
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        // Capacitor v9 builds the bridge inside super.onCreate(), so the plugin
        // must be registered before the call — after it, the builder is already
        // consumed and the registration is silently ignored ("not implemented").
        registerPlugin(CleanlyPlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}

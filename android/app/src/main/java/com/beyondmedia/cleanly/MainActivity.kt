package com.beyondmedia.cleanly

import android.os.Bundle
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // registers the Cleanly native bridge before the WebView loads
        registerPlugin(CleanlyPlugin::class.java)
    }
}

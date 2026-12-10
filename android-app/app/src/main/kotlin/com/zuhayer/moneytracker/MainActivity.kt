package com.zuhayer.moneytracker

import android.annotation.SuppressLint
import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import com.zuhayer.moneytracker.ui.theme.MoneyTrackerTheme
import java.io.File

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    enableEdgeToEdge()
    setContent {
      MoneyTrackerTheme {
        Surface(
          modifier = Modifier.fillMaxSize(),
          color = MaterialTheme.colorScheme.background
        ) {
          MoneyTrackerWebView(
            modifier = Modifier
              .fillMaxSize()
              .safeDrawingPadding()
          )
        }
      }
    }
  }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun MoneyTrackerWebView(modifier: Modifier = Modifier) {
  var webView by remember { mutableStateOf<WebView?>(null) }

  BackHandler(enabled = webView?.canGoBack() == true) {
    webView?.goBack()
  }

  AndroidView(
    modifier = modifier,
    factory = { context ->
      WebView(context).apply {
        layoutParams = ViewGroup.LayoutParams(
          ViewGroup.LayoutParams.MATCH_PARENT,
          ViewGroup.LayoutParams.MATCH_PARENT
        )
        settings.apply {
          javaScriptEnabled = true
          domStorageEnabled = true
          databaseEnabled = true
          allowFileAccess = true
          allowContentAccess = true
          mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
          useWideViewPort = true
          loadWithOverviewMode = true
        }

        addJavascriptInterface(object {
          @JavascriptInterface
          fun saveCsv(filename: String, content: String) {
            try {
              val safeName = filename.ifBlank { "money-tracker-export.csv" }
              if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                  put(MediaStore.Downloads.DISPLAY_NAME, safeName)
                  put(MediaStore.Downloads.MIME_TYPE, "text/csv")
                  put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                }
                val uri = context.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                if (uri != null) {
                  context.contentResolver.openOutputStream(uri)?.use { out ->
                    out.write(content.toByteArray(Charsets.UTF_8))
                  }
                }
              } else {
                val downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                downloadsDir.mkdirs()
                File(downloadsDir, safeName).writeText(content, Charsets.UTF_8)
              }
              post {
                Toast.makeText(context, "Saved $safeName to Downloads", Toast.LENGTH_SHORT).show()
              }
            } catch (e: Exception) {
              post {
                Toast.makeText(context, "Export failed: ${e.message}", Toast.LENGTH_LONG).show()
              }
            }
          }
        }, "AndroidDownloader")

        webChromeClient = WebChromeClient()
        webViewClient = object : WebViewClient() {
          override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
            val uri = request?.url ?: return false
            val scheme = uri.scheme?.lowercase()
            if (scheme == "http" || scheme == "https") {
              context.startActivity(Intent(Intent.ACTION_VIEW, uri))
              return true
            }
            return false
          }

          override fun onPageFinished(view: WebView?, url: String?) {
            super.onPageFinished(view, url)
            view?.evaluateJavascript(
              """
              (function() {
                if (window.__androidCsvHooked) return;
                window.__androidCsvHooked = true;
                var origClick = HTMLAnchorElement.prototype.click;
                HTMLAnchorElement.prototype.click = function() {
                  if (this.hasAttribute('download') && this.href && this.href.startsWith('blob:') && window.AndroidDownloader) {
                    var name = this.getAttribute('download') || 'export.csv';
                    fetch(this.href).then(function(r) { return r.text(); }).then(function(txt) {
                      window.AndroidDownloader.saveCsv(name, txt);
                    });
                    return;
                  }
                  return origClick.apply(this, arguments);
                };
              })();
              """.trimIndent(),
              null
            )
          }
        }

        loadUrl("file:///android_asset/index.html")
        webView = this
      }
    }
  )
}

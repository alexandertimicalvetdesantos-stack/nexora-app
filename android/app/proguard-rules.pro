# Preserve Firebase Auth & Firestore Kotlin/Java data classes during R8 minification
-keepattributes Signature
-keepattributes *Annotation*
-keep class com.nexora.social.data.** { *; }
-keepclassmembers class com.nexora.social.data.** { *; }
-dontwarn com.google.firebase.**

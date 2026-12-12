#pragma once
#include <juce_core/juce_core.h>

// ---------------------------------------------------------------------------
// AZ BEATS protection helpers
//
//  deviceCode()  short ID of this computer ("ABCDE-FGHIJ"), shown in the
//                Account tab. The admin writes it into the licence key, so a
//                key only works on the computer(s) it was issued for.
//  seal()        tamper seal for values kept on disk (free-loop counter,
//                dates, catalog cache). A seal made on another computer or
//                after manual editing does not match.
//  RFC 1123 date parsing for the server time check.
// ---------------------------------------------------------------------------
namespace azsec
{
    juce::String deviceCode();
    juce::String seal (const juce::String& data);
    bool checkSeal (const juce::String& data, const juce::String& sealHex);

    // "Sat, 12 Dec 2026 15:40:03 GMT" -> "2026-12-12" (empty if unreadable)
    juce::String dateFromHttpHeader (const juce::String& header);

    // Second storage place for sealed values (kept apart from the settings file)
    juce::File mirrorFile();
}

#include "Security.h"
#include <juce_cryptography/juce_cryptography.h>

namespace
{
    // Assembled at run time so the value does not sit in the binary as one string.
    juce::String pepper()
    {
        static const juce::uint8 a[] = { 0x41, 0x7a, 0x4d, 0x78, 0x2d, 0x39, 0x31, 0x62, 0x45, 0x34, 0x74, 0x53 };
        static const juce::uint8 b[] = { 0x73, 0x0f, 0x2a, 0x5c, 0x61, 0x13, 0x47, 0x2e, 0x08, 0x6b, 0x1d, 0x30 };
        juce::String s;
        for (size_t i = 0; i < sizeof (a); ++i)
            s << juce::String::toHexString ((int) (a[i] ^ b[i]));
        return s + "|azb|" + juce::String (sizeof (a) * 7919);
    }
}

juce::String azsec::deviceCode()
{
    static const juce::String code = []
    {
        auto raw = juce::SystemStats::getUniqueDeviceID();
        if (raw.isEmpty())
            raw = juce::SystemStats::getComputerName() + juce::SystemStats::getLogonName()
                + juce::SystemStats::getCpuModel();
        auto h = juce::SHA256 (("azb-device|" + raw).toUTF8()).toHexString().toUpperCase();
        // 10 characters from an alphabet without look-alikes (0/O, 1/I)
        const char* alpha = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        juce::String out;
        for (int i = 0; i < 10; ++i)
        {
            auto v = h.substring (i * 2, i * 2 + 2).getHexValue32();
            out << juce::String::charToString ((juce::juce_wchar) alpha[v % 32]);
            if (i == 4) out << "-";
        }
        return out;
    }();
    return code;
}

juce::String azsec::seal (const juce::String& data)
{
    auto p = pepper();
    auto inner = juce::SHA256 ((p + "|" + deviceCode() + "|" + data).toUTF8()).toHexString();
    return juce::SHA256 ((inner + "|" + p).toUTF8()).toHexString().substring (0, 32);
}

bool azsec::checkSeal (const juce::String& data, const juce::String& sealHex)
{
    return sealHex.isNotEmpty() && seal (data) == sealHex.trim();
}

juce::String azsec::dateFromHttpHeader (const juce::String& header)
{
    juce::StringArray t;
    t.addTokens (header.replace (",", " "), " ", "");
    t.removeEmptyStrings();
    if (t.size() < 4)
        return {};
    static const char* months[] = { "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec" };
    int m = -1;
    for (int i = 0; i < 12; ++i)
        if (t[2].equalsIgnoreCase (months[i])) m = i + 1;
    const int d = t[1].getIntValue(), y = t[3].getIntValue();
    if (m < 0 || d < 1 || d > 31 || y < 2024 || y > 2200)
        return {};
    return juce::String (y) + "-" + juce::String (m).paddedLeft ('0', 2) + "-" + juce::String (d).paddedLeft ('0', 2);
}

juce::File azsec::mirrorFile()
{
    auto d = juce::File::getSpecialLocation (juce::File::userApplicationDataDirectory)
                 .getChildFile ("AzmxShared");
    d.createDirectory();
    return d.getChildFile ("az.dat");
}

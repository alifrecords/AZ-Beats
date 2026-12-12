#pragma once
#include "PluginProcessor.h"
#include "Theme.h"

class AccountView : public juce::Component, private juce::Timer
{
public:
    AccountView (AZBetasProcessor& p, std::function<void (const juce::String&)> notify,
                 std::function<void()> onTierChanged);
    void paint (juce::Graphics&) override;
    void resized() override;
    void refresh();
    void visibilityChanged() override;

private:
    AZBetasProcessor& proc;
    std::function<void (const juce::String&)> notify;
    std::function<void()> onTierChanged;

    void timerCallback() override         { repaint(); }

    juce::TextEditor keyEdit;
    juce::TextButton activateBtn { "Faollashtirish" }, logoutBtn { "Kalitni o'chirish" },
                     buyBtn { "Obuna sotib olish (Telegram)" }, copyIdBtn { "ID nusxa olish" },
                     checkBtn { "Onlayn tekshirish" }, clearCacheBtn { "Keshni tozalash" };
    juce::Rectangle<int> statusArea, plansArea, keyArea, libArea;
};

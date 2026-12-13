import type { WidgetTaskHandlerProps } from 'react-native-android-widget';

import { check } from '@/db/actions';
import { runEffects } from '@/effects';

import { renderTodayWidget } from './refresh';

/** Runs headless whenever the widget is added, resized, refreshed (every 30 min) or tapped. */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
      props.renderWidget(await renderTodayWidget(props.widgetInfo));
      break;
    case 'WIDGET_CLICK':
      if (props.clickAction === 'CHECK' && typeof props.clickActionData?.itemId === 'string') {
        await check(props.clickActionData.itemId);
        // Replan reminders now: the headless task can end before the debounced effects run.
        await runEffects();
      }
      props.renderWidget(await renderTodayWidget(props.widgetInfo));
      break;
    default:
      break;
  }
}

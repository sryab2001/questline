import type { WidgetTaskHandlerProps } from 'react-native-android-widget';

import { addEntry, check } from '@/db/actions';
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
      if (props.clickAction === 'LOG' && typeof props.clickActionData?.listId === 'string' && typeof props.clickActionData?.text === 'string') {
        const { listId, text, tagId } = props.clickActionData;
        await addEntry(listId, { text, tagId: typeof tagId === 'string' ? tagId : '', amount: null, unit: '', note: '', at: Date.now() });
        await runEffects();
      }
      props.renderWidget(await renderTodayWidget(props.widgetInfo));
      break;
    default:
      break;
  }
}

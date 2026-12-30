import { isNumber, isString } from "es-toolkit/compat";
import { DateTime } from "luxon";
import { DateInput, TimeOfDay } from "../models/date.model";
import { UIDateFormat } from "../models/date-format.model";
import { isDateValue } from "../services/type-guards";
import { asNumber } from "./numbers";

const LONDON = {zone: "Europe/London"};

function paddedTimeInput(input: string, inputFormat?: string): string {
  if (inputFormat && /HH[\s]*mm/.test(inputFormat) && /\d+\.\d+/.test(input)) {
    const parts = input.split(".");
    return `${parts[0].padStart(2, "0")} ${parts[1].padStart(2, "0")}`;
  } else {
    return input;
  }
}

export function asDateTime(dateValue?: DateInput, inputFormat?: string): DateTime {
  if (DateTime.isDateTime(dateValue)) {
    return dateValue.setZone("Europe/London");
  } else if (isDateValue(dateValue)) {
    return DateTime.fromMillis(dateValue.value).setZone("Europe/London");
  } else if (dateValue instanceof Date) {
    return DateTime.fromObject({
      year: dateValue.getFullYear(),
      month: dateValue.getMonth() + 1,
      day: dateValue.getDate(),
      hour: dateValue.getHours(),
      minute: dateValue.getMinutes(),
      second: dateValue.getSeconds(),
      millisecond: dateValue.getMilliseconds()
    }, LONDON);
  } else if (isString(dateValue)) {
    const input = paddedTimeInput(dateValue, inputFormat);
    return inputFormat ? DateTime.fromFormat(input, inputFormat, LONDON) : DateTime.fromISO(input, LONDON);
  } else if (isNumber(dateValue)) {
    return DateTime.fromMillis(dateValue).setZone("Europe/London");
  } else {
    return DateTime.now().setZone("Europe/London");
  }
}

export function formattedDate(dateValue: DateInput, inputFormat: string | null | undefined, outputFormat: string): string {
  return dateValue ? asDateTime(dateValue, inputFormat).toFormat(outputFormat).replace(/\bAM\b/g, "am").replace(/\bPM\b/g, "pm") : undefined;
}

export function displayDate(dateValue: DateInput): string {
  return formattedDate(dateValue, undefined, UIDateFormat.DISPLAY_DATE);
}

export function displayDateAndTime(dateValue: DateInput): string {
  return formattedDate(dateValue, undefined, UIDateFormat.DISPLAY_DATE_AND_TIME);
}

export function isValidDate(dateValue: DateInput): boolean {
  return !!dateValue && asDateTime(dateValue).isValid;
}

export function startOfDayValue(dateValue?: DateInput): number {
  return asDateTime(dateValue).startOf("day").toMillis();
}

export function isoDateTime(dateValue?: DateInput): string {
  return asDateTime(dateValue)?.toISO({suppressMilliseconds: true});
}

export function parseTimeOfDay(startTime: string): TimeOfDay {
  const parsedTime = (startTime || "10:00 am").replace(".", ":");
  const timeValues = parsedTime.split(":");
  const hours = asNumber(timeValues[0]);
  return {
    hours: parsedTime.toLowerCase().includes("pm") && hours < 12 ? hours + 12 : hours,
    minutes: asNumber(timeValues[1])
  };
}

export function dateAndTimeValue(date: DateTime, time: TimeOfDay): number {
  const combined = date.plus({hours: time?.hours, minutes: time?.minutes});
  const adjustment = date.isInDST === combined.isInDST ? 0 : date.isInDST ? 1 : -1;
  return combined.plus({hours: adjustment}).toMillis();
}

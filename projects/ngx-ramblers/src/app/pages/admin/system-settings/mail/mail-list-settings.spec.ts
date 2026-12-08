import { MailListSettingsComponent } from "./mail-list-settings";
import { Member } from "../../../../models/member.model";
import { RetrospectiveApplyPreview } from "../../../../models/mail-list-subscription.model";

describe("Mail list update preview", () => {
  const member = (firstName: string, lastName: string): Member => ({id: `${firstName}-${lastName}`, firstName, lastName});

  function componentWith(preview: RetrospectiveApplyPreview | null): MailListSettingsComponent {
    const component = Object.create(MailListSettingsComponent.prototype) as MailListSettingsComponent;
    component.retrospectivePreview = preview;
    component["stringUtilsService"] = {pluraliseWithCount: (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`} as unknown as typeof component["stringUtilsService"];
    return component;
  }

  it("names the members who would be subscribed and unsubscribed, in name order", () => {
    const component = componentWith({
      listId: 3,
      listName: "Walk Leaders",
      changes: [
        {member: member("Sam", "Hale"), subscribed: true},
        {member: member("Kim", "Ford"), subscribed: false},
        {member: member("Alex", "Reed"), subscribed: true}
      ],
      subscribingCount: 2,
      unsubscribingCount: 1,
      keptUnsubscribedCount: 0
    });
    expect(component.changeMembers()).toEqual([
      {title: "Subscribe 2 members", names: ["Alex Reed", "Sam Hale"]},
      {title: "Unsubscribe 1 member", names: ["Kim Ford"]}
    ]);
  });

  it("leaves out a direction with nobody in it", () => {
    const component = componentWith({listId: 3, listName: "Walk Leaders", changes: [{member: member("Kim", "Ford"), subscribed: false}], subscribingCount: 0, unsubscribingCount: 1, keptUnsubscribedCount: 0});
    expect(component.changeMembers().map(group => group.title)).toEqual(["Unsubscribe 1 member"]);
    expect(componentWith(null).changeMembers()).toEqual([]);
  });
});

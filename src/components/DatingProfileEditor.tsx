import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, ReactElement, SubmitEvent, SyntheticEvent } from "react";
import {
  CalendarDays,
  Copy,
  Eye,
  Film,
  ImagePlus,
  LoaderCircle,
  MapPin,
  Sparkles,
  Trash2,
  UserRound,
  Video,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { UsernameField } from "@/components/UsernameField";
import datingProfileStyles from "./dating-profile-editor.css?inline";
import type { MemberProfile } from "@/lib/messaging";
import {
  calculateProfileAge,
  canAddProfileMedia,
  createEmptyProfileDetails,
  deleteProfileMedia,
  loadProfileEditorData,
  saveProfileDetails,
  uploadProfileMedia,
} from "@/lib/profile-data";
import type { ProfileDetails, ProfileGalleryItem, ProfileMediaType } from "@/lib/profile-data";

type ProfileTab = "edit" | "preview";

type DatingProfileEditorProps = {
  userId: string | null;
  profileName: string;
  username: string;
  profileBio: string;
  profilePhoto: string;
  memberProfile: MemberProfile | null;
  onNameChange: (value: string) => void;
  onUsernameChange: (value: string) => void;
  onBioChange: (value: string) => void;
  onProfilePhotoChange: (event: SyntheticEvent<HTMLInputElement>) => void;
  onCopyIdentity: (value: string, label: string) => void;
  onSaveBaseProfile: () => Promise<void>;
};

const profilePrompts = [
  "A perfect first date would be…",
  "The quickest way to my heart is…",
  "My simple pleasures are…",
  "The best story I can tell is…",
  "I’m looking for someone who…",
  "One thing I’ll never stop talking about…",
];

const goalOptions = [
  "A long-term relationship",
  "A life partner",
  "Something meaningful",
  "Still figuring it out",
  "New friends first",
];

const lifestyleOptions = ["", "Never", "Sometimes", "Often", "Prefer not to say"];

type ProfileTextField =
  | "gender"
  | "pronouns"
  | "city"
  | "occupation"
  | "education"
  | "relationship_goal"
  | "children"
  | "family_plans"
  | "drinking"
  | "smoking"
  | "exercise"
  | "pets"
  | "religion"
  | "prompt_one"
  | "answer_one"
  | "prompt_two"
  | "answer_two"
  | "prompt_three"
  | "answer_three";

type LifestyleField = {
  field: ProfileTextField;
  label: string;
  options: Array<string>;
};

const lifestyleFields: Array<LifestyleField> = [
  { field: "children", label: "Children", options: ["Have children", "Don't have children", "Prefer not to say"] },
  { field: "family_plans", label: "Family plans", options: ["Want children", "Don't want children", "Open to children", "Not sure", "Prefer not to say"] },
  { field: "drinking", label: "Drinking", options: lifestyleOptions.slice(1) },
  { field: "smoking", label: "Smoking", options: lifestyleOptions.slice(1) },
  { field: "exercise", label: "Exercise", options: ["Daily", "A few times a week", "Sometimes", "Rarely", "Prefer not to say"] },
  { field: "pets", label: "Pets", options: ["Have pets", "Want pets", "Love pets", "No pets", "Prefer not to say"] },
];

const profilePromptFields: Array<{
  number: number;
  promptKey: "prompt_one" | "prompt_two" | "prompt_three";
  answerKey: "answer_one" | "answer_two" | "answer_three";
}> = [
  { number: 1, promptKey: "prompt_one", answerKey: "answer_one" },
  { number: 2, promptKey: "prompt_two", answerKey: "answer_two" },
  { number: 3, promptKey: "prompt_three", answerKey: "answer_three" },
];

function detailValue(details: ProfileDetails, key: ProfileTextField): string {
  return details[key];
}

export function DatingProfileEditor({
  userId,
  profileName,
  username,
  profileBio,
  profilePhoto,
  memberProfile,
  onNameChange,
  onUsernameChange,
  onBioChange,
  onProfilePhotoChange,
  onCopyIdentity,
  onSaveBaseProfile,
}: DatingProfileEditorProps): ReactElement {
  const [activeTab, setActiveTab] = useState<ProfileTab>("edit");
  const [details, setDetails] = useState<ProfileDetails>(() => createEmptyProfileDetails(userId ?? ""));
  const [gallery, setGallery] = useState<Array<ProfileGalleryItem>>([]);
  const [loading, setLoading] = useState(userId !== null);
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const photoInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    if (userId === null) {
      setDetails(createEmptyProfileDetails(""));
      setGallery([]);
      setLoading(false);
    } else {
      setLoading(true);
      void (async () => {
        try {
          const data = await loadProfileEditorData(userId);
          if (active) {
            setDetails(data.details);
            setGallery(data.gallery);
            setStatus("");
          }
        } catch (error) {
          if (active) {
            setStatus(error instanceof Error ? error.message : "Your profile could not be loaded.");
          }
        } finally {
          if (active) {
            setLoading(false);
          }
        }
      })();
    }
    return () => {
      active = false;
    };
  }, [userId]);

  const photoCount = gallery.filter((item) => item.media_type === "image").length;
  const videoCount = gallery.filter((item) => item.media_type === "video").length;
  const profileDataLoading = loading || (userId !== null && memberProfile === null);
  const profileEditorDisabled = userId === null || profileDataLoading;
  const age = calculateProfileAge(details.date_of_birth);
  const completion = useMemo(() => {
    const complete = [
      profileName.trim().length > 0,
      profilePhoto.length > 0 || gallery.some((item) => item.media_type === "image"),
      profileBio.trim().length >= 30,
      details.relationship_goal.length > 0,
      details.city.length > 0,
      details.interests.length > 0,
      details.prompt_one.length > 0 && details.answer_one.length > 0,
    ].filter(Boolean).length;
    return Math.round((complete / 7) * 100);
  }, [profileName, profilePhoto, profileBio, gallery, details]);

  function changeDetail<K extends keyof ProfileDetails>(key: K, value: ProfileDetails[K]): void {
    setDetails((current) => ({ ...current, [key]: value }));
  }

  function changeTextDetail(key: ProfileTextField, value: string): void {
    setDetails((current) => ({ ...current, [key]: value }));
  }

  async function addMedia(file: File, type: ProfileMediaType): Promise<void> {
    if (userId === null) {
      setStatus("Sign in to add profile photos and videos.");
      return;
    }
    if (busy !== null) {
      return;
    }
    setBusy(type);
    setStatus("");
    try {
      const currentCount = type === "image" ? photoCount : videoCount;
      const item = await uploadProfileMedia(userId, file, type, currentCount);
      setGallery((current) => [...current, item]);
      setStatus(type === "image" ? "Photo added to your gallery." : "Video added to your gallery.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "This profile item could not be uploaded.");
    } finally {
      setBusy(null);
    }
  }

  async function handlePhotoSelection(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.currentTarget.files?.item(0);
    event.currentTarget.value = "";
    if (file !== null && file !== undefined) {
      await addMedia(file, "image");
    }
  }

  async function handleVideoSelection(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.currentTarget.files?.item(0);
    event.currentTarget.value = "";
    if (file !== null && file !== undefined) {
      await addMedia(file, "video");
    }
  }

  async function removeMedia(item: ProfileGalleryItem): Promise<void> {
    if (busy !== null) {
      return;
    }
    setBusy(item.id);
    setStatus("");
    try {
      const warning = await deleteProfileMedia(item);
      setGallery((current) => current.filter((entry) => entry.id !== item.id));
      setStatus(warning ?? "Item removed from your gallery.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "This profile item could not be removed.");
    } finally {
      setBusy(null);
    }
  }

  async function saveProfile(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (userId === null) {
      setStatus("Sign in to save your profile across devices.");
      return;
    }
    if (busy !== null) {
      return;
    }
    setBusy("save");
    setStatus("");
    try {
      await onSaveBaseProfile();
      const saved = await saveProfileDetails(userId, details);
      setDetails(saved);
      setStatus("Your profile is saved.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Your profile could not be saved.");
    } finally {
      setBusy(null);
    }
  }

  const firstGalleryPhoto = gallery.find((item) => item.media_type === "image");
  const heroPhoto = profilePhoto.length > 0 ? profilePhoto : firstGalleryPhoto?.signedUrl ?? "";
  const basics = [
    { label: "Gender", value: details.gender },
    { label: "Age", value: age === null ? "" : `${age}` },
    { label: "City", value: details.city },
    { label: "Work", value: details.occupation },
    { label: "Education", value: details.education },
    { label: "Height", value: details.height_cm === null ? "" : `${details.height_cm} cm` },
  ].filter((item) => item.value.length > 0);
  const lifestyle = [
    { label: "Children", value: details.children },
    { label: "Family plans", value: details.family_plans },
    { label: "Drinking", value: details.drinking },
    { label: "Smoking", value: details.smoking },
    { label: "Exercise", value: details.exercise },
    { label: "Pets", value: details.pets },
    { label: "Religion", value: details.religion },
  ].filter((item) => item.value.length > 0);
  const prompts = [
    { prompt: details.prompt_one, answer: details.answer_one },
    { prompt: details.prompt_two, answer: details.answer_two },
    { prompt: details.prompt_three, answer: details.answer_three },
  ].filter((item) => item.prompt.length > 0 && item.answer.length > 0);

  return (
      <>
      <style>{datingProfileStyles}</style>
      <section className="dating-profile-editor" aria-label="Dating profile">
      <header className="dating-profile-heading">
        <div>
          <p className="eyebrow">YOUR STORY, BEAUTIFULLY TOLD</p>
          <h2>{profileName.trim().length > 0 ? profileName : "Your story"}</h2>
          <p>Make it easy for the right person to start a conversation.</p>
        </div>
        <div className="dating-profile-completion" aria-label={`Profile ${completion}% complete`}>
          <strong>{completion}%</strong>
          <span>complete</span>
              <progress className="dating-profile-progress" max={100} value={completion} aria-hidden="true" />
        </div>
      </header>

      <div className="dating-profile-tabs" role="tablist" aria-label="Profile view">
        <Button
          type="button"
          variant={activeTab === "edit" ? "secondary" : "ghost"}
          role="tab"
          aria-selected={activeTab === "edit"}
          onClick={() => {
            setActiveTab("edit");
          }}
        >
          <Sparkles aria-hidden="true" /> Edit profile
        </Button>
        <Button
          type="button"
          variant={activeTab === "preview" ? "secondary" : "ghost"}
          role="tab"
          aria-selected={activeTab === "preview"}
          onClick={() => {
            setActiveTab("preview");
          }}
        >
          <Eye aria-hidden="true" /> Preview
        </Button>
      </div>

      {activeTab === "edit" ? (
        <form className="dating-profile-form" onSubmit={(event) => void saveProfile(event)}>
          <fieldset className="dating-profile-fields" disabled={profileEditorDisabled}>
          <section className="dating-profile-section dating-gallery-section" aria-labelledby="gallery-title">
            <div className="dating-section-heading">
              <div>
                <p className="eyebrow">FIRST IMPRESSIONS</p>
                <h3 id="gallery-title">Photos &amp; videos</h3>
                <p>Show a few moments that feel like you.</p>
              </div>
              <span className="dating-gallery-total">{photoCount + videoCount}/20</span>
            </div>
            <div className="dating-gallery-grid">
              <label className="dating-main-photo" htmlFor="dating-main-photo-input">
                {profilePhoto.length > 0 ? (
                  <img src={profilePhoto} alt="Your current main profile photo" />
                ) : (
                  <span className="dating-main-photo-empty"><UserRound aria-hidden="true" /></span>
                )}
                <span className="dating-main-photo-shade">
                  <ImagePlus aria-hidden="true" />
                  <strong>{profilePhoto.length > 0 ? "Change cover photo" : "Choose cover photo"}</strong>
                </span>
              </label>
              <Input
                id="dating-main-photo-input"
                className="dating-hidden-input"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic"
                aria-label="Choose your cover photo"
                onChange={onProfilePhotoChange}
              />
              {gallery.map((item) => (
                <article className="dating-gallery-item" key={item.id}>
                  {item.media_type === "image" ? (
                    <img src={item.signedUrl} alt={item.file_name} loading="lazy" />
                  ) : (
                    <video src={item.signedUrl} aria-label={item.file_name} controls muted playsInline preload="metadata" />
                  )}
                  <span className="dating-gallery-kind" aria-label={item.media_type === "image" ? "Photo" : "Video"}>
                    {item.media_type === "image" ? <ImagePlus aria-hidden="true" /> : <Film aria-hidden="true" />}
                  </span>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    className="dating-gallery-remove"
                    aria-label={`Remove ${item.file_name}`}
                    title="Remove from profile"
                    disabled={busy !== null}
                    onClick={() => void removeMedia(item)}
                  >
                    {busy === item.id ? <LoaderCircle className="messaging-spinner" aria-hidden="true" /> : <Trash2 aria-hidden="true" />}
                  </Button>
                </article>
              ))}
              {canAddProfileMedia("image", photoCount) ? (
                <Button
                  type="button"
                  variant="outline"
                  className="dating-gallery-add"
                  disabled={profileEditorDisabled || busy !== null}
                  onClick={() => photoInput.current?.click()}
                >
                  {busy === "image" ? <LoaderCircle className="messaging-spinner" aria-hidden="true" /> : <ImagePlus aria-hidden="true" />}
                  <strong>Add photo</strong>
                  <span>{photoCount}/10</span>
                </Button>
              ) : null}
              {canAddProfileMedia("video", videoCount) ? (
                <Button
                  type="button"
                  variant="outline"
                  className="dating-gallery-add"
                  disabled={profileEditorDisabled || busy !== null}
                  onClick={() => videoInput.current?.click()}
                >
                  {busy === "video" ? <LoaderCircle className="messaging-spinner" aria-hidden="true" /> : <Video aria-hidden="true" />}
                  <strong>Add video</strong>
                  <span>{videoCount}/10</span>
                </Button>
              ) : null}
            </div>
            <Input ref={photoInput} className="dating-hidden-input" type="file" accept="image/jpeg,image/png,image/webp,image/heic" aria-label="Upload a profile photo" onChange={(event) => void handlePhotoSelection(event)} />
            <Input ref={videoInput} className="dating-hidden-input" type="file" accept="video/mp4,video/quicktime,video/webm" aria-label="Upload a profile video" onChange={(event) => void handleVideoSelection(event)} />
            <p className="dating-gallery-note">Up to 10 photos and 10 videos. Each item can be up to 50 MB.</p>
          </section>

          <div className="dating-fields-grid">
            <label className="dating-field dating-field-wide">
              <span>Your name</span>
              <Input value={profileName} maxLength={80} autoComplete="name" placeholder="What should people call you?" onChange={(event) => {
                onNameChange(event.currentTarget.value);
              }} />
            </label>
            <div className="dating-field dating-field-wide">
              <UsernameField
                id="dating-profile-username"
                label="CHATIAMU username"
                value={username}
                currentUsername={memberProfile?.username ?? ""}
                disabled={userId === null}
                onChange={onUsernameChange}
              />
            </div>
          </div>

          {memberProfile === null ? null : (
            <section className="dating-identity-strip" aria-label="Your CHATIAMU identity">
              <div className="dating-identity-value">
                <span>Username</span>
                <strong>@{username}</strong>
              </div>
              <Button type="button" variant="ghost" size="icon" aria-label="Copy username" title="Copy username" onClick={() => {
                onCopyIdentity(username, "Username");
              }}>
                <Copy aria-hidden="true" />
              </Button>
              <div className="dating-identity-value">
                <span>Permanent CHATIAMU ID</span>
                <strong>{memberProfile.chatiamu_id}</strong>
              </div>
              <Button type="button" variant="ghost" size="icon" aria-label="Copy Chatiamu ID" title="Copy Chatiamu ID" onClick={() => {
                onCopyIdentity(memberProfile.chatiamu_id, "Chatiamu ID");
              }}>
                <Copy aria-hidden="true" />
              </Button>
            </section>
          )}

          <section className="dating-profile-section" aria-labelledby="bio-title">
            <div className="dating-section-heading">
              <div><p className="eyebrow">THE LITTLE THINGS</p><h3 id="bio-title">A little about you</h3></div>
              <span className="dating-character-count">{profileBio.length}/500</span>
            </div>
            <Textarea value={profileBio} maxLength={500} rows={4} placeholder="A place, a passion, or what a perfect Sunday looks like…" onChange={(event) => {
              onBioChange(event.currentTarget.value);
            }} />
          </section>

          <section className="dating-profile-section" aria-labelledby="looking-for-title">
            <div className="dating-section-heading">
              <div><p className="eyebrow">INTENTION</p><h3 id="looking-for-title">What are you looking for?</h3></div>
            </div>
            <label className="dating-field">
              <span>Relationship goal</span>
              <select className="dating-select" value={details.relationship_goal} onChange={(event) => {
                changeTextDetail("relationship_goal", event.currentTarget.value);
              }}>
                <option value="">Choose what feels right</option>
                {goalOptions.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
          </section>

          <section className="dating-profile-section" aria-labelledby="basics-title">
            <div className="dating-section-heading">
              <div><p className="eyebrow">A FEW DETAILS</p><h3 id="basics-title">The basics</h3></div>
            </div>
            <div className="dating-fields-grid">
              <label className="dating-field">
                <span>Birthday</span>
                <Input type="date" value={details.date_of_birth ?? ""} onChange={(event) => {
                  changeDetail("date_of_birth", event.currentTarget.value === "" ? null : event.currentTarget.value);
                }} />
                <small>Only your age appears in your preview.</small>
              </label>
              <label className="dating-field">
                <span>Gender</span>
                <Input value={details.gender} maxLength={60} placeholder="How do you describe yourself?" onChange={(event) => {
                  changeTextDetail("gender", event.currentTarget.value);
                }} />
              </label>
              <label className="dating-field">
                <span>Pronouns</span>
                <Input value={details.pronouns} maxLength={60} placeholder="e.g. she/her" onChange={(event) => {
                  changeTextDetail("pronouns", event.currentTarget.value);
                }} />
              </label>
              <label className="dating-field">
                <span>City</span>
                <Input value={details.city} maxLength={120} placeholder="Your city" onChange={(event) => {
                  changeTextDetail("city", event.currentTarget.value);
                }} />
              </label>
              <label className="dating-field">
                <span>Height (cm)</span>
                <Input type="number" min={90} max={250} value={details.height_cm ?? ""} placeholder="Optional" onChange={(event) => {
                  changeDetail("height_cm", event.currentTarget.value === "" ? null : Number(event.currentTarget.value));
                }} />
              </label>
              <label className="dating-field">
                <span>Work</span>
                <Input value={details.occupation} maxLength={120} placeholder="Your work or craft" onChange={(event) => {
                  changeTextDetail("occupation", event.currentTarget.value);
                }} />
              </label>
              <label className="dating-field">
                <span>Education</span>
                <Input value={details.education} maxLength={120} placeholder="School or area of study" onChange={(event) => {
                  changeTextDetail("education", event.currentTarget.value);
                }} />
              </label>
            </div>
          </section>

          <section className="dating-profile-section" aria-labelledby="lifestyle-title">
            <div className="dating-section-heading">
              <div><p className="eyebrow">DAY TO DAY</p><h3 id="lifestyle-title">Lifestyle</h3></div>
            </div>
            <div className="dating-fields-grid">
              {lifestyleFields.map(({ field, label, options }) => (
                <label className="dating-field" key={field}>
                  <span>{label}</span>
                  <select className="dating-select" value={detailValue(details, field)} onChange={(event) => {
                    changeTextDetail(field, event.currentTarget.value);
                  }}>
                    <option value="">Choose an answer</option>
                    {options.map((option) => <option key={option} value={option}>{option}</option>)}
                  </select>
                </label>
              ))}
              <label className="dating-field">
                <span>Religion</span>
                <Input value={details.religion} maxLength={100} placeholder="Optional" onChange={(event) => {
                  changeTextDetail("religion", event.currentTarget.value);
                }} />
              </label>
            </div>
          </section>

          <section className="dating-profile-section" aria-labelledby="interests-title">
            <div className="dating-section-heading">
              <div><p className="eyebrow">THINGS YOU LOVE</p><h3 id="interests-title">Interests</h3></div>
            </div>
            <label className="dating-field">
              <span>Your interests</span>
              <Input
                value={details.interests.join(", ")}
                maxLength={400}
                placeholder="Food markets, hiking, live music…"
                onChange={(event) => {
                  changeDetail("interests", event.currentTarget.value.split(",").map((item) => item.trim()).filter((item) => item.length > 0));
                }}
              />
              <small>Separate interests with commas.</small>
            </label>
            {details.interests.length === 0 ? null : (
              <div className="dating-interest-chips" aria-label="Selected interests">
                {details.interests.map((interest) => <span className="dating-interest-chip" key={interest}>{interest}</span>)}
              </div>
            )}
          </section>

          <section className="dating-profile-section" aria-labelledby="prompts-title">
            <div className="dating-section-heading">
              <div><p className="eyebrow">START A CONVERSATION</p><h3 id="prompts-title">Profile prompts</h3><p>Answer a few for an easy first hello.</p></div>
            </div>
            {profilePromptFields.map(({ number, promptKey, answerKey }) => (
                <div className="dating-prompt" key={number}>
                  <label className="dating-field">
                    <span>Prompt {number}</span>
                    <select className="dating-select" value={details[promptKey]} onChange={(event) => {
                      changeTextDetail(promptKey, event.currentTarget.value);
                    }}>
                      <option value="">Choose a prompt</option>
                      {profilePrompts.map((prompt) => <option key={prompt} value={prompt}>{prompt}</option>)}
                    </select>
                  </label>
                  <label className="dating-field">
                    <span>Your answer</span>
                    <Textarea value={details[answerKey]} maxLength={400} rows={2} placeholder="Make it sound like you…" onChange={(event) => {
                      changeTextDetail(answerKey, event.currentTarget.value);
                    }} />
                  </label>
                </div>
            ))}
          </section>

          <div className="dating-profile-save-row">
            <p className="dating-save-status" role="status">{status}</p>
            <Button type="submit" variant="brand" disabled={profileEditorDisabled || busy !== null}>
              {busy === "save" ? <LoaderCircle className="messaging-spinner" aria-hidden="true" /> : null}
              {busy === "save" ? "Saving…" : "Save profile"}
            </Button>
          </div>
          </fieldset>
          {profileDataLoading && userId !== null ? <p className="dating-sign-in-note" role="status">Loading your profile details…</p> : null}
          {userId === null ? <p className="dating-sign-in-note">Sign in from Messages to save your profile and gallery across devices.</p> : null}
        </form>
      ) : (
        <section className="dating-profile-preview" aria-label="Profile preview">
          {profileDataLoading ? (
            <div className="dating-preview-loading" role="status"><LoaderCircle className="messaging-spinner" aria-hidden="true" /><span>Loading your profile…</span></div>
          ) : (
            <>
              <div className="dating-preview-cover">
                {heroPhoto.length > 0 ? <img src={heroPhoto} alt="Profile preview" /> : <span className="dating-preview-empty"><UserRound aria-hidden="true" /></span>}
                <div className="dating-preview-cover-copy">
                  <p className="eyebrow">YOUR PROFILE PREVIEW</p>
                  <h3>{profileName.trim().length > 0 ? profileName : "Your name"}{age === null ? "" : `, ${age}`}</h3>
                  {details.city.length > 0 ? <p><MapPin aria-hidden="true" />{details.city}</p> : null}
                </div>
              </div>
              <div className="dating-preview-body">
                {details.relationship_goal.length > 0 ? <p className="dating-preview-goal"><Sparkles aria-hidden="true" />{details.relationship_goal}</p> : null}
                {profileBio.trim().length > 0 ? <section className="dating-preview-section"><h4>About</h4><p>{profileBio}</p></section> : null}
                {gallery.length > 0 ? (
                  <section className="dating-preview-section"><h4>Photos &amp; videos</h4><div className="dating-preview-gallery">
                    {gallery.map((item) => item.media_type === "image"
                      ? <img key={item.id} src={item.signedUrl} alt={item.file_name} loading="lazy" />
                      : <video key={item.id} src={item.signedUrl} aria-label={item.file_name} controls muted playsInline preload="metadata" />)}
                  </div></section>
                ) : null}
                {basics.length > 0 ? <section className="dating-preview-section"><h4>Basics</h4><div className="dating-preview-facts">
                  {basics.map((item) => <div className="dating-preview-fact" key={item.label}><span>{item.label}</span><strong>{item.value}</strong></div>)}
                </div></section> : null}
                {lifestyle.length > 0 ? <section className="dating-preview-section"><h4>Lifestyle</h4><div className="dating-preview-facts">
                  {lifestyle.map((item) => <div className="dating-preview-fact" key={item.label}><span>{item.label}</span><strong>{item.value}</strong></div>)}
                </div></section> : null}
                {details.interests.length > 0 ? <section className="dating-preview-section"><h4>Interests</h4><div className="dating-interest-chips">
                  {details.interests.map((interest) => <span className="dating-interest-chip" key={interest}>{interest}</span>)}
                </div></section> : null}
                {prompts.map((item) => <section className="dating-preview-prompt" key={item.prompt}><span>{item.prompt}</span><p>{item.answer}</p></section>)}
                {profileBio.trim().length === 0 && gallery.length === 0 && basics.length === 0 && details.interests.length === 0 && prompts.length === 0 ? (
                  <div className="dating-preview-empty-copy"><CalendarDays aria-hidden="true" /><p>Your profile details will come together here as you fill them in.</p></div>
                ) : null}
              </div>
            </>
          )}
        </section>
      )}
      </section>
      </>
  );
}
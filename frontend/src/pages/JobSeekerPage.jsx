import { useState } from 'react';
import WorkspaceLayout from '../components/WorkspaceLayout.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { useAuth } from '../services/auth.jsx';

function ProfileForm({ initialProfile }) {
  const { request } = useAuth();
  const [profile, setProfile] = useState(initialProfile);
  const [bio, setBio] = useState(initialProfile.bio || '');
  const [picture, setPicture] = useState(initialProfile.profile_picture_url || '');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  async function saveProfile(event) {
    event.preventDefault();
    setError('');
    setSaved(false);
    setPending(true);
    try {
      const updated = await request('/profile', {
        method: 'PATCH', body: { bio: bio || null, profile_picture_url: picture.trim() || null },
      });
      setProfile(updated);
      setPicture(updated.profile_picture_url || '');
      setSaved(true);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      {profile.profile_picture_url && (
        <img className="profile-picture" src={profile.profile_picture_url} alt={`${profile.name}'s profile`} referrerPolicy="no-referrer" />
      )}
      <dl className="job-facts">
        <div><dt>Name</dt><dd>{profile.name}</dd></div>
        <div><dt>Email</dt><dd>{profile.email}</dd></div>
      </dl>
      <form onSubmit={saveProfile}>
        <fieldset disabled={pending}>
          <legend className="visually-hidden">Edit profile</legend>
          <label htmlFor="profile-bio">Short bio</label>
          <textarea id="profile-bio" rows="4" maxLength={2000} value={bio} onChange={(event) => {
            setBio(event.target.value);
            setSaved(false);
          }} placeholder="Tell us a little about yourself." />
          <label htmlFor="profile-picture">Profile picture URL</label>
          <input id="profile-picture" type="url" maxLength={2048} value={picture} onChange={(event) => {
            setPicture(event.target.value);
            setSaved(false);
          }} placeholder="https://example.com/photo.png" />
          {error && <p className="form-error" role="alert">{error}</p>}
          {saved && <p role="status">Profile saved.</p>}
          <button type="submit">Save Profile</button>
        </fieldset>
      </form>
    </>
  );
}

export default function JobSeekerPage({ user }) {
  const { data, error, loading, refresh } = useApiResource('/profile');
  return (
    <WorkspaceLayout title={user.role === 'employer' ? 'Employer workspace' : 'Job seeker workspace'} user={user}>
      <div className="page-heading">
        <h1>My profile</h1>
        <p>View your account and edit your profile.</p>
      </div>
      <section className="panel" aria-labelledby="profile-heading">
        <h2 id="profile-heading">Account details</h2>
        {loading ? <p role="status">Loading your profile…</p> : error ? (
          <div role="alert"><p>{error.message}</p><button type="button" onClick={refresh}>Try Again</button></div>
        ) : <ProfileForm initialProfile={data} />}
      </section>
    </WorkspaceLayout>
  );
}

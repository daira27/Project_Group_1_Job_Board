import { apiRequest, ApiError } from './api.js';
import { filterJobs } from '../utils/jobs.js';

function checkJob(job) {
  return job && Number.isSafeInteger(Number(job.id)) && Number(job.id) > 0 && typeof job.title === 'string';
}

function checkJobs(jobs) {
  if (!Array.isArray(jobs) || !jobs.every(checkJob)) {
    throw new ApiError('The job service returned an unexpected response. Please try again.');
  }
  return jobs;
}

export async function getJobs({ signal } = {}) {
  signal?.throwIfAborted();
  return checkJobs(await apiRequest('/jobs', { signal }));
}

export async function searchJobs(filters, { signal, fallbackJobs } = {}) {
  signal?.throwIfAborted();

  // check keywords locally since the api only searches job titles
  const params = new URLSearchParams();
  for (const key of ['location', 'job_type', 'salary', 'employer']) {
    if (filters[key]) params.set(key, filters[key]);
  }

  let jobs;
  try {
    const query = params.toString();
    jobs = checkJobs(await apiRequest(`/jobs/search${query ? `?${query}` : ''}`, { signal }));
  } catch (error) {
    // filter the loaded jobs if the search route is missing
    if (![404, 405].includes(error.status)) throw error;
    jobs = fallbackJobs ?? await getJobs({ signal });
  }
  return filterJobs(jobs, filters);
}

export async function getJob(jobId, { signal } = {}) {
  signal?.throwIfAborted();
  if (!/^\d+$/.test(jobId) || !Number.isSafeInteger(Number(jobId)) || Number(jobId) < 1) {
    throw new ApiError('This job could not be found. Check the link and try again.', 404);
  }

  try {
    const job = await apiRequest(`/jobs/${encodeURIComponent(jobId)}`, { signal });
    if (!checkJob(job)) throw new ApiError('The job service returned an unexpected response.');
    return job;
  } catch (error) {
    if (error.status === 404) throw new ApiError('This job could not be found. It may have been removed.', 404);
    throw error;
  }
}

// Which of three lines is longest? A softmax over the evidence for each line plus position biases.
data {
  int<lower=0> N;                                // number of trials
  vector[N] delta;                               // how much longer the target line is, in pixels
  array[N] int<lower=0, upper=2> target_index;   // which line is the target
  array[N] int<lower=0, upper=2> y;              // which line was chosen
}
parameters {
  real<lower=0> sensitivity;                     // to 4 pixels, which are 2% of the other lines
  real bias_b;                                   // how much B is preferred to A
  real bias_c;                                   // how much C is preferred to A
}
transformed parameters {
  vector[N] log_lik;                             // log probability of each choice
  for (n in 1:N) {
    vector[3] utility = [0, bias_b, bias_c]';                    // ' makes a column of it
    utility[target_index[n] + 1] += sensitivity * delta[n] / 4;  // Stan counts from 1
    log_lik[n] = categorical_logit_lpmf(y[n] + 1 | utility);
  }
}
model {
  sensitivity ~ lognormal(0, 0.5);
  bias_b ~ normal(0, 0.5);
  bias_c ~ normal(0, 0.5);
  target += sum(log_lik);
}

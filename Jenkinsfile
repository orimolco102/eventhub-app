pipeline {
  agent any

  options {
    timeout(time: 20, unit: 'MINUTES')
    disableConcurrentBuilds()
  }
  environment {
    AWS_REGION = 'eu-central-1'
  }

  stages {
    stage('Test API') {
      agent {
        docker {
          image 'node:22-bookworm'
          reuseNode true
        }
      }
      environment {
        HOME = "${WORKSPACE}"
      }
      steps {
        dir('api') {
          sh 'npm ci'
          sh 'npm test'
        }
      }
    }

    stage('Build images') {
      steps {
        sh '''
          docker build -t eventhub-app-web:${GIT_COMMIT} web
          docker build -t eventhub-app-api:${GIT_COMMIT} api
          docker build -t eventhub-app-backup:${GIT_COMMIT} backup
        '''
        
      }
    }

    stage('push to ECR') {
      when {
        branch 'main'
      }
      steps {
        sh '''
          set -u
          ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
          # gets the account id with the getcaller
          REGISTRY="$ACCOUNT_ID.dkr.ecr.$AWS_REGION.amazonaws.com"
          # logs docker in to ecr
          aws ecr get-login-password | docker login --username AWS --password-stdin "$REGISTRY"

          docker tag "eventhub-app-web:$GIT_COMMIT" "$REGISTRY/eventhub-app-web:$GIT_COMMIT"
          docker push "$REGISTRY/eventhub-app-web:$GIT_COMMIT"

          docker tag "eventhub-app-api:$GIT_COMMIT" "$REGISTRY/eventhub-app-api:$GIT_COMMIT"
          docker push "$REGISTRY/eventhub-app-api:$GIT_COMMIT"

          docker tag "eventhub-app-backup:$GIT_COMMIT" "$REGISTRY/eventhub-app-backup:$GIT_COMMIT"
          docker push "$REGISTRY/eventhub-app-backup:$GIT_COMMIT"

          docker logout "$REGISTRY"
          '''
      }
    }

    stage('update gitops repo') {
      when {
        branch 'main'
      }
      steps {
          withCredentials([gitUsernamePassword(credentialsId: 'github-gitops')]) {
            sh '''
              set -u
              rm -rf gitops
              git clone https://github.com/orimolco102/eventhub-gitops.git gitops
              cd gitops

              sed -i "s/newTag: .*/newTag: \\"$GIT_COMMIT\\"/" k8s/kustomization.yaml

              git config user.name "jenkins"
              git config user.email "jenkins@eventhub.local"

              git add .
              git diff --cached --quiet || git commit -m "Deploy $GIT_COMMIT"
              git push origin main
            '''
          
        }
      }
    }
  }
}